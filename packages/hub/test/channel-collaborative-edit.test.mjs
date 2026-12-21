import assert from "node:assert/strict";
import { test } from "node:test";
import { MessageAuthorityError } from "@xmatrix/db";
import { postgresMessageMutation, postgresProductMessage } from "../src/postgres-message-authority.ts";
import { addedSummonTexts, planDocumentWork } from "../src/channel-messages.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import { channelMessage, effectiveEditMentionScope, WORK_TARGET_INSTANCE_KEY } from "../src/runtime-transport/channel-message-frame.ts";
import {
  decodeRelayV2MessagePayloadBundle,
  prepareRelayV2MessageRecord,
  RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
} from "../src/relay-v2-message-record.ts";
import { base64UrlDecodeBytes, base64UrlEncodeBytes } from "../src/relay-v2-primitives.ts";
import { agentInstanceAttachment, AttachedSocket } from "./support/runtime-transport.mjs";
import { recordingRuntimeNamespace } from "./support/runtime-namespace.mjs";
import { registeredRunRows } from "../../db/test/registered-run.fixture.mjs";
import { activePlacementRow, sessionAuthorityDatabase } from "./support/postgres-database.mjs";

function editPlan(edited, instances, options = {}) {
  return planDocumentWork(effectiveEditMentionScope(edited, options.previousBody), instances, {
    body: edited.body, explicitOnly: options.hasNewInstanceSummon, excludeInstanceId: options.excludeInstanceId,
  });
}

const selectEditNotifyInstanceIds = (...args) => editPlan(...args).liveIds;
const selectEditRestingWakePlan = (...args) => editPlan(...args).resting;

const SENT_AT = "2026-12-02T17:00:00.000Z";
const ENV_BASE = { RELAY_POSTGRES_SHARD_ID: "shard-0" };

async function makeStoredBlock({
  messageId = "msg-agent-1",
  authorKind = "agent",
  authorId = "agent:owner-1:claude",
  messageKind = "xmatrix.message.text",
  body = "Original agent paragraph",
  senderSnapshot = {
    kind: "agent",
    agentId: "agent:owner-1:claude",
    agentName: "claude",
    instanceId: "inst-1",
    channelInstanceId: "1",
    label: "claude:1",
  },
  appMetadata,
  recalledAt = null,
} = {}) {
  const prepared = await prepareRelayV2MessageRecord({
    messageId,
    channelId: "ch-1",
    timelineSequence: 4,
    senderKind: authorKind,
    senderId: authorId,
    messageKind,
    payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
    entityVersion: 1,
    sentAt: SENT_AT,
    body,
    senderSnapshot,
    ...(appMetadata ? { residual: { appMetadata } } : {}),
  });
  return {
    message_id: messageId,
    channel_id: "ch-1",
    timeline_sequence: 4,
    entity_version: 1,
    author_kind: authorKind,
    author_id: authorId,
    message_kind: messageKind,
    sent_at: SENT_AT,
    created_at: SENT_AT,
    updated_at: SENT_AT,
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
}

function liveAgent(id) {
  return { kind: "agent", id, writeProof: { instanceId: id, runId: "run-1", executionKey: "current" } };
}

function makeEditDb(row, { isAdmin = false, liveInstances = [], onBeforeLock } = {}) {
  let currentRow = { ...row };
  const blockRevisionQueries = [];
  const mutations = [];
  const placement = activePlacementRow("shard-0", "sp-1");
  const directoryRow = {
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
  };
  const db = sessionAuthorityDatabase((spec) => {
    const registered = registeredRunRows(spec, { spaceId: "sp-1", channelId: "ch-1" });
    if (registered) return registered;
    if (spec.name === "agent_channel_registered_run_access_v2") return [{
      owner_user_id: "owner-1", channel_id: "ch-1", instance_channel_id: "ch-1", status: "running",
      metadata_json: { executionKey: "current" },
    }];
    if (spec.name === "space_placement_resolve_v1") return [placement];
    if (spec.name?.startsWith("channel_space_directory_resolve_")) return [directoryRow];
    if (spec.name === "channel_capability_read_v1" || spec.name === "channel_capability_check_v1" ||
        spec.name === "message_active_command" || spec.name === "message_active_command_preflight" ||
        spec.text?.includes("FROM data.channels")) {
      return [{ channel_id: "ch-1", space_id: "sp-1", mode: "open", metadata_json: {}, authorized: true }];
    }
    if (spec.name === "message_mutation_candidate_read_v1" ||
        spec.name === "message_mutation_candidate_read_deleted_v1") {
      return [{ ...currentRow }];
    }
    if (spec.name === "message_mutation_candidate_lock_v1") {
      if (onBeforeLock) currentRow = onBeforeLock(currentRow);
      return [{ ...currentRow }];
    }
    if (spec.name === "message_mutation_admin_v1") {
      return isAdmin ? [{ user_id: spec.values[1] }] : [];
    }
    if (spec.name === "message_mutation_finalize_v1" || spec.name === "message_mutation_finalize_no_bump_v1") {
      mutations.push(JSON.parse(spec.values[5]));
      return [];
    }
    if (spec.name === "message_edit_update_v1" || spec.name === "message_edit_update_with_launch_v1") {
      currentRow = {
        ...currentRow,
        entity_version: spec.values[3],
        content_hash: spec.values[4],
        edited_at: spec.values[5],
        updated_at: spec.values[5],
        payload_bundle_base64: spec.values[9],
        body_hash: spec.values[4],
        sender_snapshot_digest: spec.values[10],
        record_digest: spec.values[11],
      };
      return [{ message_id: currentRow.message_id }];
    }
    if (spec.name === "message_attachment_collection_update_v1") {
      currentRow = {
        ...currentRow,
        attachments_json: JSON.parse(spec.values[3]),
        entity_version: spec.values[4],
        updated_at: spec.values[5],
      };
      return [{ message_id: currentRow.message_id }];
    }
    if (spec.name === "message_recall_update_v1" || spec.name === "message_delete_update_v1") {
      currentRow = {
        ...currentRow,
        ...(spec.name === "message_recall_update_v1"
          ? { recalled_at: spec.values[3] }
          : { deleted_at: spec.values[3] }),
        entity_version: spec.values[4],
        updated_at: spec.values[3],
        content_hash: spec.values[5],
        payload_kind: "redacted",
        payload_ref: spec.values[7],
        payload_bundle_base64: null,
        body_hash: null,
      };
      return [{ message_id: currentRow.message_id }];
    }
    if (typeof spec.name === "string" && spec.name.startsWith("block_revision_")) {
      blockRevisionQueries.push({ name: spec.name, values: spec.values });
      if (spec.name.includes("latest") || spec.name.includes("read")) return [];
      return [{ revision_no: blockRevisionQueries.length }];
    }
    if (spec.name === "message_live_recipients_open_v1" || spec.name === "message_live_recipients_private_v1") {
      return [{ user_id: "user-member" }];
    }
    if (spec.name === "message_live_instance_owners_v1") {
      return liveInstances.map((inst) => ({ owner_user_id: inst.ownerUserId }));
    }
    return [];
  });
  return {
    db,
    getRow: () => currentRow,
    blockRevisionQueries,
    mutations,
  };
}

test("Human member collaboratively edits an Agent prose block, preserves original author, stamps editedBy, and forces block_revisions", async () => {
  const row = await makeStoredBlock({
    body: "Updated text",
    appMetadata: { [WORK_TARGET_INSTANCE_KEY]: "inst-1" },
  });
  const { db, getRow, blockRevisionQueries } = makeEditDb(row, { isAdmin: false });
  const editorSnapshot = { kind: "user", userId: "user-daniel", label: "Daniel", email: "daniel@example.test" };

  const result = await postgresMessageMutation(
    ENV_BASE,
    "edit-message",
    {
      commandId: "cmd-coedit-1",
      channelId: "ch-1",
      messageId: row.message_id,
      expectedEntityVersion: 1,
      body: "Updated collaboratively by Daniel",
      actorSnapshot: editorSnapshot,
      principal: { kind: "user", id: "user-daniel" },
    },
    { database: db, spaceId: "sp-1", placement: { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 } },
  );

  // Original Agent author is strictly preserved; Daniel is recorded as editedBy.
  assert.equal(result.from.kind, "agent");
  assert.equal(result.from.agentName, "claude");
  assert.equal(result.from.instanceId, "inst-1");
  assert.deepEqual(result.editedBy, editorSnapshot);
  assert.equal(result.entityVersion, 2);

  // Persisted bundle keeps original workTarget and projects editedBy on subsequent history reads.
  const updatedRow = getRow();
  const decoded = decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(updatedRow.payload_bundle_base64));
  assert.equal(decoded.body, "Updated collaboratively by Daniel");
  assert.equal(decoded.residual?.appMetadata?.[WORK_TARGET_INSTANCE_KEY], "inst-1");
  const projected = postgresProductMessage({
    messageId: updatedRow.message_id,
    channelId: updatedRow.channel_id,
    sequence: updatedRow.timeline_sequence,
    senderKind: updatedRow.author_kind,
    senderId: updatedRow.author_id,
    messageKind: updatedRow.message_kind,
    sentAt: updatedRow.sent_at,
    editedAt: updatedRow.edited_at,
    payloadBundleBase64: updatedRow.payload_bundle_base64,
    reactions: [],
    annotations: [],
    attachments: [],
  });
  assert.equal(projected.from.kind, "agent");
  assert.deepEqual(projected.editedBy, editorSnapshot);
  assert.equal(projected.editStart, 8);
  assert.equal(channelMessage(result.editedMessage)?.editStart, 8);

  // Collaborative edit ALWAYS writes block_revisions even when BLOCK_REVISIONS_ENABLED is unset.
  assert.ok(blockRevisionQueries.length > 0, "collaborative edit writes block_revisions history");

  // When original author edits their own block later, stale editedBy is cleared.
  const selfResult = await postgresMessageMutation(
    ENV_BASE,
    "edit-message",
    {
      commandId: "cmd-self-edit-2",
      channelId: "ch-1",
      messageId: row.message_id,
      expectedEntityVersion: 2,
      body: "Agent refined it again",
      principal: liveAgent("agent:owner-1:claude"),
    },
    { database: db, spaceId: "sp-1", placement: { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 } },
  );
  assert.equal(selfResult.editedBy, undefined);
  assert.equal(selfResult.editRouting.hasExact, false);
});

test("Collaborative edit and removal fail closed on system, app, activity, card, thread-root, and streaming blocks for Humans and Agents", async () => {
  const cases = [
    { label: "system author", opts: { authorKind: "system", authorId: "system:xmatrix" }, expectedCode: "message_not_editable" },
    { label: "app author", opts: { authorKind: "app", authorId: "app:github" }, expectedCode: "message_not_editable" },
    { label: "activity kind", opts: { messageKind: "xmatrix.activity" }, expectedCode: "message_not_editable" },
    { label: "system_fact provenance", opts: { appMetadata: { xmatrixProvenance: "system_fact" } }, expectedCode: "message_not_editable" },
    { label: "event card metadata", opts: { appMetadata: { xmatrixEventCard: { title: "Alert" } } }, expectedCode: "message_not_editable" },
    { label: "settings card metadata", opts: { appMetadata: { xmatrixSettingsRequest: { id: "s1" } } }, expectedCode: "message_not_editable" },
    { label: "questionnaire metadata", opts: { appMetadata: { questionnaire: { questions: [] } } }, expectedCode: "message_not_editable" },
    { label: "thread-root prefix", opts: { messageId: "thread-root:m-1" }, expectedCode: "message_not_editable" },
    { label: "norn-ask prefix", opts: { messageId: "norn-ask:req-1" }, expectedCode: "message_not_editable" },
    { label: "streaming block", opts: { appMetadata: { xmatrixStreaming: true } }, expectedCode: "block_streaming" },
  ];

  for (const entry of cases) {
    for (const principal of [
      { kind: "user", id: "user-daniel" },
      { kind: "agent", id: "agent:owner-1:antigravity" },
    ]) {
      const row = await makeStoredBlock(entry.opts);
      const { db } = makeEditDb(row, { isAdmin: principal.kind === "user" });
      await assert.rejects(
        () => postgresMessageMutation(
          ENV_BASE,
          "edit-message",
          {
            commandId: `cmd-reject-edit-${principal.kind}-${entry.label}`,
            channelId: "ch-1",
            messageId: row.message_id,
            expectedEntityVersion: 1,
            body: "Attempted override",
            principal,
          },
          { database: db, spaceId: "sp-1", placement: { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 } },
        ),
        (err) => err instanceof MessageAuthorityError && err.status === 409 && err.code === entry.expectedCode,
        `${principal.kind} edit on ${entry.label} must fail closed with 409 ${entry.expectedCode}`,
      );
    }

    // Agents must also fail closed when attempting to recall or delete non-prose / streaming blocks.
    const removeRow = await makeStoredBlock(entry.opts);
    const { db: removeDb } = makeEditDb(removeRow);
    await assert.rejects(
      () => postgresMessageMutation(
        ENV_BASE,
        "delete-message",
        {
          commandId: `cmd-reject-delete-agent-${entry.label}`,
          channelId: "ch-1",
          messageId: removeRow.message_id,
          expectedEntityVersion: 1,
          principal: liveAgent("agent:owner-1:antigravity"),
        },
        { database: removeDb, spaceId: "sp-1", placement: { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 } },
      ),
      (err) => err instanceof MessageAuthorityError && err.status === 409 && err.code === entry.expectedCode,
      `agent delete on ${entry.label} must fail closed with 409 ${entry.expectedCode}`,
    );
  }

  // Non-admin Humans cannot delete card/system blocks, while Space owner/admin moderation stays intact.
  const cardRow = await makeStoredBlock({ appMetadata: { xmatrixEventCard: { title: "Alert" } } });
  const { db: memberDb } = makeEditDb(cardRow, { isAdmin: false });
  await assert.rejects(
    () => postgresMessageMutation(
      ENV_BASE,
      "delete-message",
      {
        commandId: "cmd-member-delete-card-forbidden",
        channelId: "ch-1",
        messageId: cardRow.message_id,
        expectedEntityVersion: 1,
        principal: { kind: "user", id: "user-member" },
      },
      { database: memberDb, spaceId: "sp-1", placement: { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 } },
    ),
    (err) => err instanceof MessageAuthorityError && err.status === 403 && err.code === "forbidden",
  );

  const { db: adminDb, getRow: getAdminRow } = makeEditDb(cardRow, { isAdmin: true });
  const moderated = await postgresMessageMutation(
    ENV_BASE,
    "delete-message",
    {
      commandId: "cmd-admin-delete-card",
      channelId: "ch-1",
      messageId: cardRow.message_id,
      expectedEntityVersion: 1,
      principal: { kind: "user", id: "user-admin" },
    },
    { database: adminDb, spaceId: "sp-1", placement: { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 } },
  );
  assert.equal(moderated.entityVersion, 2);
  assert.ok(getAdminRow().deleted_at);
});

test("Channel-authorized Agent collaboratively edits and removes Human and peer-Agent prose blocks with forced block_revisions", async () => {
  const agentSnapshot = {
    identityId: "agent:owner-1:antigravity",
    kind: "agent",
    label: "antigravity",
    agentName: "antigravity",
    userId: "user-daniel",
    instanceId: "ch-1:6",
  };
  const scope = { spaceId: "sp-1", placement: { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 } };

  // 1. Agent co-edits a Human's prose block: preserves Human `from`, stamps Agent `editedBy`, records block_revisions.
  const humanRow = await makeStoredBlock({
    messageId: "msg-human-1",
    authorKind: "user",
    authorId: "user-daniel",
    body: "Original human draft",
    senderSnapshot: { kind: "user", userId: "user-daniel", label: "Daniel" },
  });
  const { db: humanDb, getRow: getHumanRow, blockRevisionQueries: humanRevisions, mutations: humanMutations } = makeEditDb(humanRow);
  const editedHuman = await postgresMessageMutation(
    ENV_BASE,
    "edit-message",
    {
      commandId: "cmd-agent-coedit-human",
      channelId: "ch-1",
      messageId: humanRow.message_id,
      expectedEntityVersion: 1,
      body: "Crystallized design summary",
      actorSnapshot: agentSnapshot,
      principal: liveAgent("agent:owner-1:antigravity"),
    },
    { ...scope, database: humanDb },
  );
  assert.equal(editedHuman.from.kind, "user");
  assert.equal(editedHuman.from.userId, "user-daniel");
  assert.deepEqual(editedHuman.editedBy, agentSnapshot);
  assert.equal(humanMutations.at(-1).wakeBody, "Crystallized design summary");
  assert.equal(editedHuman.editedMessage.body, "Crystallized design summary");
  assert.ok(humanRevisions.length > 0, "agent co-edit records block_revisions");
  assert.equal(getHumanRow().entity_version, 2);

  // 2. Agent permanently deletes a stopped peer Agent's obsolete prose block with forced block_revisions backup.
  const peerAgentRow = await makeStoredBlock({
    messageId: "msg-peer-agent-1",
    authorKind: "agent",
    authorId: "agent:owner-1:codex",
    body: "Superseded discussion block",
    senderSnapshot: { kind: "agent", agentId: "agent:owner-1:codex", agentName: "codex", label: "codex:1" },
  });
  const { db: peerDb, getRow: getPeerRow, blockRevisionQueries: peerRevisions } = makeEditDb(peerAgentRow);
  const deletedPeer = await postgresMessageMutation(
    ENV_BASE,
    "delete-message",
    {
      commandId: "cmd-agent-delete-peer",
      channelId: "ch-1",
      messageId: peerAgentRow.message_id,
      expectedEntityVersion: 1,
      principal: liveAgent("agent:owner-1:antigravity"),
    },
    { ...scope, database: peerDb },
  );
  assert.equal(deletedPeer.entityVersion, 2);
  assert.ok(getPeerRow().deleted_at);
  assert.ok(peerRevisions.length > 0, "cross-author delete forces block_revisions audit snapshot");

  // 3. Agent recalls a Human's obsolete prose block with forced block_revisions backup.
  const recallRow = await makeStoredBlock({
    messageId: "msg-human-recall",
    authorKind: "user",
    authorId: "user-daniel",
    body: "Delete this paragraph please",
    senderSnapshot: { kind: "user", userId: "user-daniel", label: "Daniel" },
  });
  const { db: recallDb, getRow: getRecallRow, blockRevisionQueries: recallRevisions } = makeEditDb(recallRow);
  const recalled = await postgresMessageMutation(
    ENV_BASE,
    "recall-message",
    {
      commandId: "cmd-agent-recall-human",
      channelId: "ch-1",
      messageId: recallRow.message_id,
      expectedEntityVersion: 1,
      principal: liveAgent("agent:owner-1:antigravity"),
    },
    { ...scope, database: recallDb },
  );
  assert.equal(recalled.entityVersion, 2);
  assert.ok(getRecallRow().recalled_at);
  assert.ok(recallRevisions.length > 0, "cross-author recall forces block_revisions audit snapshot");

  // 4. Human co-editing an Agent prose block can attach a pasted image (coedit access).
  const agentAttachRow = await makeStoredBlock({
    messageId: "msg-agent-attach-1",
    authorKind: "agent",
    authorId: "agent:owner-1:antigravity",
    body: "Agent prose block",
    senderSnapshot: { kind: "agent", agentId: "agent:owner-1:antigravity", agentName: "antigravity", label: "antigravity:2" },
  });
  const { db: attachDb, getRow: getAttachRow } = makeEditDb(agentAttachRow);
  const attached = await postgresMessageMutation(
    ENV_BASE,
    "message-attachment",
    {
      commandId: "cmd-human-coedit-attach",
      channelId: "ch-1",
      messageId: agentAttachRow.message_id,
      expectedEntityVersion: 1,
      actorUserId: "user-daniel",
      principal: { kind: "user", id: "user-daniel" },
      sealedAttachments: [{
        id: "att-1",
        name: "screenshot.png",
        mimeType: "image/png",
        size: 1234,
        contentHash: "a".repeat(64),
        objectKey: "private-r2/test/att-1",
      }],
    },
    { ...scope, database: attachDb },
  );
  assert.equal(attached.attachments?.length, 1);
  assert.equal(attached.attachments?.[0]?.id, "att-1");
  assert.equal(getAttachRow().entity_version, 2);

  // 5. Attaching to a non-prose system block still fails closed under coedit.
  const systemAttachRow = await makeStoredBlock({
    messageId: "msg-system-attach-1",
    authorKind: "system",
    authorId: "system",
    body: "System event",
    senderSnapshot: { kind: "system", label: "System" },
  });
  const { db: sysAttachDb } = makeEditDb(systemAttachRow);
  await assert.rejects(
    postgresMessageMutation(
      ENV_BASE,
      "message-attachment",
      {
        commandId: "cmd-human-system-attach",
        channelId: "ch-1",
        messageId: systemAttachRow.message_id,
        expectedEntityVersion: 1,
        actorUserId: "user-daniel",
        principal: { kind: "user", id: "user-daniel" },
        sealedAttachments: [{
          id: "att-2",
          name: "blocked.png",
          mimeType: "image/png",
          size: 1234,
          contentHash: "b".repeat(64),
          objectKey: "private-r2/test/att-2",
        }],
      },
      { ...scope, database: sysAttachDb },
    ),
    (err) => err?.status === 409 && err?.code === "message_not_editable",
  );
});

test("transport separates context updates from directed edits and wakes only the targeted Agents", async () => {
  const transport = new AgentInstanceRuntimeTransport({
    async authenticate() { throw new Error("unexpected"); },
    async execute() { return { frames: [] }; },
    async disconnected() {},
  });
  const sock1 = new AttachedSocket(agentInstanceAttachment({
    principal: {
      ownerUserId: "owner-1",
      agentName: "claude",
      agentId: "agent:owner-1:claude",
      spaceId: "sp-1",
      channelId: "ch-1",
      runId: "run-1",
      executionKey: "exec-1",
      machineId: "machine-1",
    },
    run: { channelId: "ch-1", instanceId: "inst-1", channelInstanceId: "1", status: "running", instanceStatus: "idle" },
  }));
  const sock2 = new AttachedSocket(agentInstanceAttachment({
    principal: {
      ownerUserId: "owner-1",
      agentName: "codex",
      agentId: "agent:owner-1:codex",
      spaceId: "sp-1",
      channelId: "ch-1",
      runId: "run-2",
      executionKey: "exec-2",
      machineId: "machine-1",
    },
    run: { channelId: "ch-1", instanceId: "inst-2", channelInstanceId: "2", status: "running", instanceStatus: "idle" },
  }));
  assert.equal(transport.rehydrate(sock1, sock1.deserializeAttachment()), true);
  assert.equal(transport.rehydrate(sock2, sock2.deserializeAttachment()), true);

  const calls = [];
  const env = {
    ...ENV_BASE,
    RELAY_RUNTIME: recordingRuntimeNamespace(calls, async (_name, request) => {
      const payload = await request.json();
      const agent = payload.instances === false
        ? { matched: 0, delivered: 0, interrupted: 0, wokenInstanceIds: [] }
        : transport.deliverChannelMessage(payload);
      return Response.json({ agent });
    }),
  };

  // 1) Context-only update: both Agents get channel_message_updated, ZERO get woken.
  const passivePayload = {
    channelId: "ch-1",
    messageId: "msg-1",
    sequence: 4,
    entityVersion: 2,
    body: "Edited without handoff",
    sentAt: SENT_AT,
    editedAt: SENT_AT,
    from: { kind: "agent", agentName: "claude", instanceId: "inst-1", label: "claude:1" },
    deliveryKind: "update",
  };
  const passiveRes = transport.deliverChannelMessage({
    ...passivePayload,
    reportLiveDeliveryInventory: true,
  });
  assert.equal(passiveRes.wokenInstanceIds, undefined);
  assert.equal(passiveRes.workDeliveredInstanceIds, undefined);
  assert.deepEqual(
    (passiveRes.connectedInstances ?? []).map((entry) => entry.instanceId).sort(),
    ["inst-1", "inst-2"],
    "passive update reports all actually-connected live sockets when requested",
  );
  assert.equal(sock1.sent.filter((f) => f.type === "channel_message_updated").length, 1);
  assert.equal(sock1.sent.filter((f) => f.type === "channel_message_received").length, 0);
  assert.equal(sock2.sent.filter((f) => f.type === "channel_message_received").length, 0);

  // 2) Directed pause-commit wake (`wakeSubscriberInstanceIds: ["inst-2"]`): ONLY codex:2 wakes.
  const directedRes = transport.deliverChannelMessage({
    ...passivePayload,
    body: "@codex:2 please take over this updated paragraph",
    wakeSubscriberInstanceIds: ["inst-2"],
    reportLiveDeliveryInventory: true,
  });
  assert.deepEqual(directedRes.wokenInstanceIds, ["inst-2"]);
  assert.deepEqual(directedRes.workDeliveredInstanceIds, ["inst-2"]);
  assert.equal(sock1.sent.filter((f) => f.type === "channel_message_received").length, 0, "unrelated peer inst-1 stays asleep");
  assert.equal(sock2.sent.filter((f) => f.type === "channel_message_received").length, 1, "targeted inst-2 wakes once");

  // 2b) Fallback wake with `wakeOnlyTargetedSubscribers: true` skips non-targeted sockets completely.
  const sock1CountBefore = sock1.sent.length;
  const sock2CountBefore = sock2.sent.length;
  const targetedOnlyRes = transport.deliverChannelMessage({
    channelId: "ch-1",
    messageId: "m-edit-1",
    sequence: 9,
    entityVersion: 2,
    body: "Fallback wake for human edit",
    sentAt: SENT_AT,
    from: { kind: "user", userId: "user-daniel", label: "Daniel" },
    wakeSubscriberInstanceIds: ["inst-2"],
    wakeOnlyTargetedSubscribers: true,
    reportLiveDeliveryInventory: true,
  });
  assert.deepEqual(targetedOnlyRes.wokenInstanceIds, ["inst-2"]);
  assert.deepEqual(targetedOnlyRes.workDeliveredInstanceIds, ["inst-2"]);
  assert.equal(sock1.sent.length, sock1CountBefore, "non-targeted socket receives zero frames on wakeOnlyTargetedSubscribers");
  assert.equal(sock2.sent.length, sock2CountBefore + 1, "targeted socket receives exactly one work frame");
  assert.equal(sock2.sent[sock2.sent.length - 1].type, "channel_message_received");
  assert.equal(sock2.sent[sock2.sent.length - 1].deliveryIntent, undefined);
  assert.ok(env.RELAY_RUNTIME, "namespace helper available");

  // 3) Target selection for committed edits.
  const instances = [
    { id: "inst-1", agentName: "claude", channelInstanceId: "1", label: "claude:1", status: "idle", lastSeenAt: "2026-12-02T21:40:00.000Z" },
    { id: "inst-2", agentName: "codex", channelInstanceId: "2", label: "codex:2", status: "online", lastSeenAt: "2026-12-02T21:10:00.000Z" },
    { id: "inst-3", agentName: "gemini", channelInstanceId: "3", label: "gemini:3", status: "offline", lastSeenAt: "2026-12-02T20:00:00.000Z" },
    { id: "inst-4", agentName: "antigravity", channelInstanceId: "4", label: "antigravity:4", status: "busy", lastSeenAt: "2026-12-02T20:05:00.000Z" },
  ];
  assert.deepEqual(
    selectEditNotifyInstanceIds(
      { body: "Please check @codex:2", from: { kind: "agent", instanceId: "inst-1" } },
      instances,
    ),
    ["inst-2"],
    "explicit @mention overrides original Agent author",
  );
  assert.deepEqual(
    selectEditNotifyInstanceIds(
      { body: "Clarified requirement without mention", from: { kind: "agent", instanceId: "inst-1" } },
      instances,
    ),
    ["inst-1", "inst-2", "inst-4"],
    "editing an Agent block without an @mention wakes all live Agents",
  );
  assert.deepEqual(
    selectEditNotifyInstanceIds(
      { body: "Human block tweaked without mention", from: { kind: "user", userId: "user-daniel" } },
      instances,
    ),
    ["inst-1", "inst-2", "inst-4"],
    "editing a Human block without @mention wakes all live Agents",
  );
  assert.deepEqual(
    selectEditNotifyInstanceIds(
      { body: "Human block edited while all live peers are busy", from: { kind: "user", userId: "user-daniel" } },
      [
        { id: "inst-b1", agentName: "claude", channelInstanceId: "1", label: "claude:1", status: "busy", lastSeenAt: "2026-12-02T21:45:00.000Z" },
        { id: "inst-b2", agentName: "codex", channelInstanceId: "2", label: "codex:2", status: "busy", lastSeenAt: "2026-12-02T21:30:00.000Z" },
      ],
    ),
    ["inst-b1", "inst-b2"],
    "when every live Agent is busy, wakes every live Agent",
  );
  assert.deepEqual(
    selectEditNotifyInstanceIds(
      { body: "Human block ignores unreachable machine", from: { kind: "user", userId: "user-daniel" } },
      [
        { id: "inst-unreach", agentName: "claude", channelInstanceId: "1", label: "claude:1", status: "idle", offlineReason: "machine_offline", lastSeenAt: "2026-12-02T20:00:00.000Z" },
        { id: "inst-live", agentName: "codex", channelInstanceId: "2", label: "codex:2", status: "idle", lastSeenAt: "2026-12-02T21:50:00.000Z" },
      ],
    ),
    ["inst-live"],
    "instances with offlineReason are excluded from live wake list",
  );
  assert.deepEqual(
    selectEditNotifyInstanceIds(
      { body: "Mentioning offline @gemini:3", from: { kind: "user", userId: "user-daniel" } },
      instances,
    ),
    [],
    "explicitly addressing an offline instance never falls back to waking a different Agent",
  );
  assert.deepEqual(
    selectEditNotifyInstanceIds(
      { body: "Mentioning unknown @ghost:99", from: { kind: "user", userId: "user-daniel" } },
      instances,
    ),
    [],
    "explicitly addressing a nonexistent @name:N never falls back to waking an unrelated Agent",
  );
  assert.deepEqual(
    selectEditNotifyInstanceIds(
      { body: "@all please review the updated spec", from: { kind: "user", userId: "user-daniel" } },
      instances,
    ),
    ["inst-1", "inst-2", "inst-4"],
    "operational @all broadcast wakes every live Instance",
  );
  assert.deepEqual(
    selectEditNotifyInstanceIds(
      { body: "Edited offline peer Agent block without mention", from: { kind: "agent", instanceId: "inst-3", agentName: "gemini", label: "gemini:3" } },
      instances,
    ),
    ["inst-1", "inst-2", "inst-4"],
    "editing an offline Agent block wakes all live Agents",
  );
  assert.deepEqual(
    selectEditNotifyInstanceIds(
      { body: "Blank author metadata", from: { kind: "agent", agentId: "agent:owner-1:unknown", label: "", agentName: "" } },
      instances,
    ),
    ["inst-1", "inst-2", "inst-4"],
    "blank label/agentName wakes all live Agents cleanly",
  );
  assert.deepEqual(
    selectEditNotifyInstanceIds(
      { body: "Edited non-user block", from: { kind: "system", label: "xMatrix" } },
      instances,
    ),
    ["inst-1", "inst-2", "inst-4"],
    "editing a non-user block without explicit @mention wakes all live Agents",
  );
  assert.deepEqual(
    selectEditNotifyInstanceIds(
      { body: "Please launch @antigravity machine:test-box", from: { kind: "user", userId: "user-daniel" } },
      instances,
      { hasNewInstanceSummon: true },
    ),
    [],
    "newly summoned new-instance mention does not mis-wake an unrelated idlest live peer",
  );
  assert.deepEqual(
    selectEditNotifyInstanceIds(
      { body: "@codex:2 also launch @antigravity", from: { kind: "user", userId: "user-daniel" } },
      instances,
      { hasNewInstanceSummon: true },
    ),
    ["inst-2"],
    "explicit @name:N still wakes that exact live peer alongside a new-instance summon",
  );
  assert.deepEqual(
    selectEditNotifyInstanceIds(
      {
        body: "React JSX 主要问题是什么？\n\n等 @claude:1 把当前重构收尾后再试跑。",
        from: { kind: "agent", instanceId: "inst-4", agentName: "antigravity", label: "antigravity:4" },
      },
      instances,
      { previousBody: "React JSX 不是状态机重灾区。\n\n等 @claude:1 把当前重构收尾后再试跑。" },
    ),
    ["inst-1", "inst-2", "inst-4"],
    "prose edit on an Agent block containing a stale @peer:N wakes all live peers (including the block author) instead of being hijacked by the old mention",
  );
  assert.deepEqual(
    selectEditNotifyInstanceIds(
      {
        body: "Clarified question\n\nEarlier note mentioned offline @gemini:3.",
        from: { kind: "agent", instanceId: "inst-4", agentName: "antigravity", label: "antigravity:4" },
      },
      instances,
      { previousBody: "Earlier note mentioned offline @gemini:3." },
    ),
    ["inst-1", "inst-2", "inst-4"],
    "prose edit on an Agent block containing a stale offline @peer:N never suppresses waking live peers",
  );
  assert.deepEqual(
    selectEditNotifyInstanceIds(
      {
        body: "Follow-up @antigravity:4\n\n等 @claude:1 收尾。",
        from: { kind: "agent", instanceId: "inst-4", agentName: "antigravity", label: "antigravity:4" },
      },
      instances,
      { previousBody: "等 @claude:1 收尾。" },
    ),
    ["inst-4"],
    "newly added @antigravity:4 in an Agent block edit wakes ONLY the newly mentioned instance",
  );
  assert.deepEqual(
    selectEditNotifyInstanceIds(
      {
        body: "Refined question @antigravity:4",
        from: { kind: "user", userId: "user-daniel" },
      },
      instances,
      { previousBody: "Initial question @antigravity:4" },
    ),
    ["inst-4"],
    "refining a Human block without adding new mentions keeps addressing its explicit @name:N",
  );
  assert.deepEqual(
    selectEditNotifyInstanceIds(
      {
        body: "Original @claude:1 and now @antigravity:4 please check",
        from: { kind: "user", userId: "user-daniel" },
      },
      instances,
      { previousBody: "Original @claude:1" },
    ),
    ["inst-4"],
    "adding a new @name:N to a Human block that already mentioned another peer targets ONLY the newly added peer",
  );
});

test("addedSummonTexts extracts only newly introduced operational new-instance summons across edits", () => {
  assert.deepEqual(
    addedSummonTexts("Initial draft", "Initial draft @antigravity"),
    ["@antigravity"],
  );
  assert.deepEqual(
    addedSummonTexts(
      "@codex fix bug",
      "@codex fix bug\n\n@antigravity machine:test-box model:gemini-4-neon-high check this",
    ),
    ["@antigravity machine:test-box model:gemini-4-neon-high"],
  );
  assert.deepEqual(
    addedSummonTexts("Already mentioned @antigravity", "Already mentioned @antigravity and tweaked wording"),
    [],
  );
  assert.deepEqual(
    addedSummonTexts("Normal text", "In code: `@antigravity` and quoted:\n> @claude"),
    [],
  );
});

test("selectEditRestingWakePlan mirrors send-message resting wake rules on Human edits", () => {
  const restingOnly = [
    { id: "inst-old", agentName: "claude", channelInstanceId: "1", label: "claude:1", status: "offline", rest: "sleeping", lastSeenAt: "2026-12-02T08:00:00.000Z" },
    { id: "inst-new", agentName: "antigravity", channelInstanceId: "2", label: "antigravity:2", status: "offline", rest: "sleeping", lastSeenAt: "2026-12-03T08:49:00.000Z" },
    { id: "inst-failed", agentName: "gemini", channelInstanceId: "3", label: "gemini:3", status: "offline", rest: "wake_failed", lastSeenAt: "2026-12-03T09:00:00.000Z" },
  ];
  assert.deepEqual(
    selectEditRestingWakePlan(
      { body: "Please check the latest build", from: { kind: "agent", instanceId: "inst-new" } },
      restingOnly,
    ),
    { mode: "all" },
    "unmentioned edits reach all resting peers",
  );
  assert.deepEqual(
    selectEditRestingWakePlan(
      { body: "Please check @claude:1", from: { kind: "agent", instanceId: "inst-new" } },
      restingOnly,
    ),
    { mode: "targets", instanceIds: ["inst-old"] },
    "explicit @name:N wakes that exact resting instance",
  );
  assert.deepEqual(
    selectEditRestingWakePlan(
      { body: "@all please pick this up", from: { kind: "user", userId: "user-daniel" } },
      restingOnly,
    ),
    { mode: "all" },
    "operational @all wakes every resting instance",
  );

  const mixed = [
    { id: "inst-live", agentName: "grok", channelInstanceId: "2", label: "grok:2", status: "idle", lastSeenAt: "2026-12-03T09:50:00.000Z" },
    ...restingOnly,
  ];
  assert.deepEqual(
    selectEditRestingWakePlan(
      { body: "Unmentioned follow-up", from: { kind: "agent", instanceId: "inst-live" } },
      mixed,
    ),
    { mode: "all" },
    "a live instance does not suppress sleeping peers",
  );
  assert.deepEqual(
    selectEditRestingWakePlan(
      { body: "Hey @claude:1 wake up", from: { kind: "user", userId: "user-daniel" } },
      mixed,
    ),
    { mode: "targets", instanceIds: ["inst-old"] },
    "explicit @name:N still wakes that resting instance even when another peer is live",
  );
  assert.deepEqual(
    selectEditRestingWakePlan(
      { body: "Hey @grok:2 check this", from: { kind: "user", userId: "user-daniel" } },
      mixed,
    ),
    { mode: "none" },
    "explicitly addressing a live instance wakes no resting peer",
  );
  assert.deepEqual(
    selectEditRestingWakePlan(
      { body: "Launch @codex for this", from: { kind: "user", userId: "user-daniel" } },
      restingOnly,
      { hasNewInstanceSummon: true },
    ),
    { mode: "none" },
    "newly introduced @harness summon does not wake unrelated resting peers",
  );
  assert.deepEqual(
    selectEditRestingWakePlan(
      { body: "@claude:1 and launch @codex", from: { kind: "user", userId: "user-daniel" } },
      restingOnly,
      { hasNewInstanceSummon: true },
    ),
    { mode: "targets", instanceIds: ["inst-old"] },
    "explicit resting @name:N still wakes alongside a newly introduced summon",
  );
  assert.deepEqual(
    selectEditRestingWakePlan(
      { body: "/kill all", from: { kind: "user", userId: "user-daniel" } },
      restingOnly,
    ),
    { mode: "none" },
    "control/stop directives never wake resting instances",
  );
  assert.deepEqual(
    selectEditRestingWakePlan(
      { body: "@claude:1:reborn", from: { kind: "user", userId: "user-daniel" } },
      restingOnly,
    ),
    { mode: "none" },
    "reborn directives own their target instead of triggering resting wake",
  );
  assert.deepEqual(
    selectEditRestingWakePlan(
      {
        body: "Added follow-up question\n\nEarlier note mentioned @claude:1.",
        from: { kind: "agent", instanceId: "inst-new" },
      },
      restingOnly,
      { previousBody: "Earlier note mentioned @claude:1." },
    ),
    { mode: "all" },
    "prose edit on an Agent block containing a stale @peer:N reaches all peers",
  );
});

test("edit-message retries version conflicts and three-way merges concurrent edits instead of failing 409", async () => {
  const initialBody = "Line 1 original\n\nLine 2 original";
  const row = await makeStoredBlock({ body: initialBody });
  let lockCalls = 0;
  const agentRow = await makeStoredBlock({
    messageId: row.message_id,
    body: "Line 1 original\n\nLine 2 refined by Agent",
  });
  const { db } = makeEditDb(row, {
    onBeforeLock: (current) => {
      lockCalls += 1;
      return lockCalls === 1 ? { ...agentRow, entity_version: 2 } : current;
    },
  });
  const editOpts = { database: db, spaceId: "sp-1", placement: { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 } };
  const runEdit = (input) => postgresMessageMutation(
    ENV_BASE,
    "edit-message",
    {
      channelId: "ch-1",
      messageId: row.message_id,
      actorSnapshot: { kind: "user", userId: "user-daniel", label: "Daniel" },
      principal: { kind: "user", id: "user-daniel" },
      ...input,
    },
    editOpts,
  );

  const merged = await runEdit({
    commandId: "cmd-concurrent-merge-1",
    body: "Line 1 edited by Daniel\n\nLine 2 original",
  });
  assert.equal(lockCalls, 2, "retried once after concurrent version bump");
  assert.equal(merged.entityVersion, 3);
  assert.equal(merged.editedMessage.body, "Line 1 edited by Daniel\n\nLine 2 refined by Agent");

  // Overlapping edit against an already-committed edit converges cleanly without 409 quarantine
  // or blockquote conflict markers (matching Pages `page-session.ts` & `channel-block-session.ts`).
  const convergedOverlap = await runEdit({
    commandId: "cmd-basebody-merge-2",
    baseBody: "Line 1 edited by Daniel\n\nLine 2 original",
    body: "Line 1 edited by Daniel\n\nLine 2 rewritten by Daniel",
  });
  assert.equal(convergedOverlap.editedMessage.body, "Line 1 edited by Daniel\n\nLine 2 rewritten by Daniel");
  assert.equal(convergedOverlap.editedMessage.body.includes("Concurrent edit"), false);

  // Monotonic continuation arriving with a stale baseBody converges cleanly without a blockquote conflict marker.
  await runEdit({ commandId: "cmd-continuation-seed-3", body: "当前 web/hub" });
  const fullBody = "当前 web/hub 加载异常慢 @antigravity machine:dev-box";
  const continued = await runEdit({
    commandId: "cmd-continuation-merge-4",
    baseBody: "当前",
    body: fullBody,
  });
  assert.equal(continued.editedMessage.body, fullBody);
  assert.equal(continued.editedMessage.body.includes("Concurrent edit"), false);

  // Explicit expectedEntityVersion keeps strict CAS 409 behavior.
  await assert.rejects(
    () => runEdit({
      commandId: "cmd-strict-cas-3",
      expectedEntityVersion: 1,
      body: "Should fail strict CAS",
    }),
    (error) => error instanceof MessageAuthorityError && error.code === "message_version_conflict" && error.status === 409,
  );

  const runDanielEditOn = (database, messageId, fields) => postgresMessageMutation(
    ENV_BASE,
    "edit-message",
    {
      channelId: "ch-1",
      messageId,
      actorSnapshot: { kind: "user", userId: "user-daniel", label: "Daniel" },
      principal: { kind: "user", id: "user-daniel" },
      ...fields,
    },
    { ...editOpts, database },
  );

  // Same-person overlapping edit with a stale baseBody converges cleanly without 409 or
  // `[Concurrent edit by ...]` markers.
  const ownRow = await makeStoredBlock({
    messageId: "msg-own-rewrite",
    authorKind: "user",
    authorId: "user-daniel",
    body: "怎么还会有冲突呢？那正确的东西就是不会有任何处理。",
    senderSnapshot: { kind: "user", userId: "user-daniel", label: "Daniel" },
  });
  const { db: ownDb } = makeEditDb(ownRow);
  const corrected = "怎么还会有冲突呢？那正确的东西就是不会有任何冲突";
  const selfRewriteStale = await runDanielEditOn(ownDb, ownRow.message_id, {
    commandId: "cmd-own-rewrite-stale",
    baseBody: "怎么还会有冲突呢？",
    body: corrected,
  });
  assert.equal(selfRewriteStale.editedMessage.body, corrected);
  assert.equal(selfRewriteStale.editedMessage.body.includes("Concurrent edit"), false);
  const selfRewrite = await runDanielEditOn(ownDb, ownRow.message_id, {
    commandId: "cmd-own-rewrite-1",
    baseBody: "怎么还会有冲突呢？那正确的东西就是不会有任何冲突",
    body: corrected,
  });
  assert.equal(selfRewrite.editedMessage.body, corrected);
  assert.equal(selfRewrite.editedMessage.body.includes("Concurrent edit"), false);

  // Cross-author co-edit (Daniel editing an Agent's block): converges cleanly without
  // `[Concurrent edit by Daniel]` or 409 quarantine banners.
  const agentBlock = await makeStoredBlock({
    messageId: "msg-agent-coedit-cjk",
    authorKind: "agent",
    authorId: "agent:owner:antigravity",
    body: "旧结论段落\n\n优化缓存方案",
    senderSnapshot: { kind: "agent", label: "antigravity:1", instanceId: "ch-1:1" },
  });
  const { db: coeditDb } = makeEditDb(agentBlock);
  const firstCoedit = await runDanielEditOn(coeditDb, agentBlock.message_id, {
    commandId: "cmd-agent-coedit-1",
    baseBody: "旧结论段落\n\n优化缓存方案",
    body: "旧结论段落补充\n\n优化缓存的话，我们可以降低成本",
  });
  assert.equal(firstCoedit.entityVersion, 2);
  const finalCoeditBody = "优化缓存的话，我们是不是可以进一步降低成本，提高加价来提高利润，同时对客户价格还下降";
  const secondCoedit = await runDanielEditOn(coeditDb, agentBlock.message_id, {
    commandId: "cmd-agent-coedit-2-stale",
    baseBody: "旧结论段落\n\n优化缓存方案",
    body: finalCoeditBody,
  });
  assert.equal(secondCoedit.editedMessage.body.includes("Concurrent edit"), false);
  assert.equal(secondCoedit.editedMessage.body.includes("removed this block"), false);
  assert.equal(secondCoedit.editedMessage.body.includes("提高利润"), true);
});

test("channelMessage carries bounded previousBody on edits and selectEditNotifyInstanceIds excludes self-wake", () => {
  const frame = channelMessage({
    channelId: "ch-1",
    messageId: "m-109",
    sequence: 109,
    sentAt: SENT_AT,
    editedAt: "2026-12-04T08:10:00.000Z",
    editedBy: { kind: "agent", id: "agent:antigravity", label: "antigravity:8", instanceId: "ch-1:8" },
    from: { kind: "agent", id: "agent:antigravity", label: "antigravity:8" },
    body: "Updated spec",
    previousBody: "Old spec",
  });
  assert.equal(frame?.previousBody, "Old spec");

  const unchanged = channelMessage({
    channelId: "ch-1",
    messageId: "m-109",
    sequence: 109,
    sentAt: SENT_AT,
    editedAt: "2026-12-04T08:10:00.000Z",
    from: { kind: "user", id: "u-1", label: "Daniel" },
    body: "Same spec",
    previousBody: "Same spec",
  });
  assert.equal(unchanged?.previousBody, undefined);

  const peers = [
    { id: "ch-1:8", agentName: "antigravity", channelInstanceId: "8", label: "antigravity:8", status: "online" },
    { id: "ch-1:9", agentName: "codex", channelInstanceId: "9", label: "codex:9", status: "online" },
  ];
  const woken = selectEditNotifyInstanceIds(
    {
      from: { kind: "agent", instanceId: "ch-1:8" },
      editedBy: { kind: "agent", instanceId: "ch-1:8" },
      body: "Updated spec @all",
    },
    peers,
    { previousBody: "Old spec", excludeInstanceId: "ch-1:8" },
  );
  assert.deepEqual(woken, ["ch-1:9"]);
});

test("edit-message reads liveRouting and openQuestionsByInstance inside its commit transaction with zero extra DB round trips", async () => {
  const row = await makeStoredBlock({
    authorKind: "user",
    authorId: "user-daniel",
    body: "Before fast edit",
    senderSnapshot: { kind: "user", userId: "user-daniel", label: "Daniel" },
  });
  const queries = [];
  const base = makeEditDb(row, { isAdmin: false });
  const routingRow = {
    recipient_count: "2",
    recipient_user_ids: ["user-daniel", "user-peer"],
    instance_owner_user_ids: ["user-daniel"],
    attention_summaries: [],
    open_questions: [{ request_ref: "q-42", asker_instance_id: "ch-1:1", text: "Ship fast?" }],
  };
  const wrappedDb = {
    ...base.db,
    transaction: async (meta, fn) => base.db.transaction(meta, (tx) => fn({
      ...tx,
      query: async (spec) => {
        queries.push(spec.name);
        if (spec.name === "message_live_routing_v1") return [routingRow];
        return tx.query(spec);
      },
    })),
  };

  const result = await postgresMessageMutation(
    ENV_BASE,
    "edit-message",
    {
      commandId: "cmd-single-tx-routing",
      channelId: "ch-1",
      messageId: row.message_id,
      expectedEntityVersion: 1,
      body: "After fast edit",
      actorSnapshot: { kind: "user", userId: "user-daniel", label: "Daniel" },
      principal: { kind: "user", id: "user-daniel" },
    },
    { database: wrappedDb, spaceId: "sp-1", placement: { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 } },
  );

  assert.deepEqual(result.liveRouting, {
    recipientUserIds: ["user-daniel", "user-peer"],
    recipientNotifications: [],
    instanceOwnerUserIds: ["user-daniel"],
    openQuestionsByInstance: {
      "ch-1:1": [{ requestRef: "q-42", text: "Ship fast?" }],
    },
  });
  assert.equal(queries.filter((name) => name === "message_live_routing_v1").length, 1);
  assert.equal(queries.includes("norn_open_question_cards_by_asker_v1"), false);
});

test("edit-message canonicalizes attachment UUIDs against committed attachments without Concurrent edit conflict and returns attachments", async () => {
  const uploadUuid = "869b08e2-87b2-408e-a70b-5396cfe21b0e";
  const originalBody = "本频道此前规划的所有整改项至此已全部闭环。";
  const row = await makeStoredBlock({
    messageId: "msg-agent-attachment-merge",
    body: `${originalBody}\n\n![image.png](attachment:${uploadUuid})`,
    appMetadata: {
      xmatrixLastEditedBy: { kind: "user", userId: "user-daniel", label: "Daniel" },
    },
  });
  row.attachments_json = [
    {
      id: uploadUuid,
      name: "image.png",
      mimeType: "image/png",
      size: 34814,
      mediaId: "media-1",
    },
  ];
  const { db } = makeEditDb(row);
  const canonicalBody = `${originalBody}\n\n![image.png](attachment:1)`;
  const editInput = {
    commandId: "cmd-attachment-canonical-merge",
    channelId: "ch-1",
    messageId: row.message_id,
    baseBody: originalBody,
    body: canonicalBody,
    principal: { kind: "user", id: "user-daniel" },
    actorSnapshot: { kind: "user", userId: "user-daniel", label: "Daniel" },
  };
  const result = await postgresMessageMutation(ENV_BASE, "edit-message", editInput, {
    database: db,
    spaceId: "sp-1",
    placement: { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 },
  });

  assert.equal(result.editedMessage.body, canonicalBody);
  assert.equal(result.editedMessage.body.includes("Concurrent edit"), false);
  assert.equal(result.editedMessage.body.includes(uploadUuid), false);
  assert.equal(Array.isArray(result.attachments), true);
  assert.equal(result.attachments.length, 1);
  assert.equal(result.attachments[0].id, uploadUuid);
});

test("every changed body records its delivery scope at commit even with a legacy false flag", async () => {
  const baseline = "桌面端已恢复，真机复测待完成。";
  const row = await makeStoredBlock({ body: baseline });
  const { db, mutations } = makeEditDb(row);
  const edit = async (body, options = {}) => {
    const version = mutations.length + 1;
    const result = await postgresMessageMutation({ ...ENV_BASE, JEV_AI_GATEWAY_API_KEY: "test-jev-key" }, "edit-message", {
      commandId: `edit-${version}`, channelId: "ch-1", messageId: row.message_id,
      expectedEntityVersion: version, body, ...options,
      actorSnapshot: { kind: "user", userId: "user-daniel", label: "Daniel" },
      principal: { kind: "user", id: "user-daniel" },
    }, { database: db, spaceId: "sp-1", placement: { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 } });
    return { ...mutations.at(-1), message: result.editedMessage };
  };

  const settled = baseline + "申请发正式";
  const wake = await edit(settled, { notifyAgents: false });
  assert.equal(wake.wakeBody, settled);
  assert.equal(wake.message.previousBody, baseline);
  assert.equal(wake.wakeMentionScope, "");
  assert.equal(Object.hasOwn(wake, "notifyAgents"), false);

  // Older clients send a second, unchanged settle request after the first commit.
  const duplicate = await edit(settled, { notifyAgents: true });
  assert.equal(duplicate.wakeMentionScope, null);
  assert.equal(duplicate.wakeBody, undefined);

  // Even a single trailing punctuation mark, formatting or a fragment is work.
  let previous = settled;
  for (const body of [settled + "。", settled + "  。", "**" + settled + "**  。", "我发现这个"]) {
    const changed = await edit(body);
    assert.equal(changed.wakeBody, body);
    assert.equal(changed.message.previousBody, previous);
    previous = body;
  }

  const directed = await edit("@antigravity:1 please review");
  assert.equal(directed.wakeMentionScope, "@antigravity:1");
  const summon = await edit("@codex please review");
  assert.equal(summon.wakeMentionScope, "", "a new summon still records wake-all delivery for existing peers on replay");
});

test("voice checkpoints cannot silence a manual edit or run a quoted summon", async () => {
  const original = "**Voice transcript**\n\n- **You**: Hello";
  const row = await makeStoredBlock({
    body: original, authorKind: "user", authorId: "user-daniel",
    senderSnapshot: { kind: "user", userId: "user-daniel", label: "Daniel" },
  });
  const { db, mutations } = makeEditDb(row);
  const write = (expectedEntityVersion, options) => postgresMessageMutation(ENV_BASE, "edit-message", {
    commandId: `voice-${expectedEntityVersion}`, channelId: "ch-1", messageId: row.message_id,
    expectedEntityVersion, principal: { kind: "user", id: "user-daniel" }, ...options,
  }, { database: db, spaceId: "sp-1", placement: { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 } });
  const checkpoint = original + "\n- **Voice**: @codex";
  await write(1, { baseBody: original, voiceTranscript: checkpoint });
  assert.equal(mutations.at(-1).wakeMentionScope, null);
  await write(2, {
    baseBody: checkpoint,
    voiceTranscript: checkpoint,
    fold: { defaultCollapsed: true, summary: "Hello · 2 turns", kind: "voice" },
  });
  assert.equal(mutations.at(-1).wakeMentionScope, null);
  const edited = original + "!";
  await write(3, { baseBody: checkpoint, body: edited });
  assert.equal(mutations.at(-1).wakeBody, edited);
  await assert.rejects(write(4, { baseBody: edited, voiceTranscript: "ordinary prose" }), { status: 409 });
});

test("non-admin human participant can permanently dismiss runtime-failure notices while edits, agents, and non-problem system blocks stay blocked", async () => {
  const retryId = "a".repeat(64);
  const failureRow = await makeStoredBlock({
    messageId: "notice-quota-1",
    authorKind: "system",
    authorId: "system:xmatrix",
    messageKind: "xmatrix.system.runtime-failure",
    body: "Provider account usage limit reached",
    senderSnapshot: { kind: "system", id: "system:xmatrix", label: "xMatrix" },
    appMetadata: {
      xmatrixProvenance: "system_fact",
      xmatrixSystemNotice: true,
      kind: "xmatrix.quota-retry-offer",
      xmatrixQuotaRetryId: retryId,
    },
  });
  const member = { kind: "user", id: "user-member" };
  const depsFor = (row) => {
    const built = makeEditDb(row, { isAdmin: false });
    return {
      ...built,
      deps: {
        database: built.db,
        spaceId: "sp-1",
        placement: { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 },
      },
    };
  };

  // Non-admin human can permanently delete the runtime-failure notice and a block revision is recorded.
  const delCtx = depsFor(failureRow);
  const deleted = await postgresMessageMutation(ENV_BASE, "delete-message", {
    commandId: "dismiss-problem-1",
    channelId: "ch-1",
    messageId: failureRow.message_id,
    principal: member,
  }, delCtx.deps);
  assert.ok(deleted.deletedAt, "dismissed notice carries deletedAt");
  assert.ok(delCtx.blockRevisionQueries.length > 0, "cross-author dismissal persists block revision audit");

  // Non-admin human still cannot edit the runtime-failure notice.
  const editCtx = depsFor(failureRow);
  await assert.rejects(
    postgresMessageMutation(ENV_BASE, "edit-message", {
      commandId: "edit-problem-1",
      channelId: "ch-1",
      messageId: failureRow.message_id,
      body: "tampered",
      principal: member,
    }, editCtx.deps),
    (error) => error instanceof MessageAuthorityError && error.code === "message_not_editable",
  );

  // Agents still cannot delete runtime-failure notices.
  const agentCtx = depsFor(failureRow);
  await assert.rejects(
    postgresMessageMutation(ENV_BASE, "delete-message", {
      commandId: "agent-dismiss-problem-1",
      channelId: "ch-1",
      messageId: failureRow.message_id,
      principal: liveAgent("agent-1"),
    }, agentCtx.deps),
    (error) => error instanceof MessageAuthorityError && error.code === "message_not_editable",
  );

  // Non-problem system notices (e.g. secret request) remain admin-only for deletion.
  const secretRow = await makeStoredBlock({
    messageId: "notice-secret-1",
    authorKind: "system",
    authorId: "system:xmatrix",
    messageKind: "xmatrix.system.secret-request",
    body: "Add API key",
    senderSnapshot: { kind: "system", id: "system:xmatrix", label: "xMatrix" },
    appMetadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true },
  });
  const secretCtx = depsFor(secretRow);
  await assert.rejects(
    postgresMessageMutation(ENV_BASE, "delete-message", {
      commandId: "member-delete-secret-1",
      channelId: "ch-1",
      messageId: secretRow.message_id,
      principal: member,
    }, secretCtx.deps),
    (error) => error instanceof MessageAuthorityError && error.code === "message_not_editable",
  );
});
