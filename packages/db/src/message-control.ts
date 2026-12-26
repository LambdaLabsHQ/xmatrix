import { enqueueQuestionnaireAnswer, type QuestionnaireAnswerRoute, type QuestionnaireWake } from "./questionnaire-wake.js";
import { writeWithCommitCheck } from "./transaction-recovery.js";
import type { QueryResultRow } from "pg";
import {
  CHANNEL_DOCUMENT_COMMENT_NAMESPACE, CHANNEL_ACTIVITY_MESSAGE_KIND, CHANNEL_MEDIA_OWNER_KIND,
  CHANNEL_MEDIA_SCHEME, CHANNEL_QUIET_MESSAGE_KIND, channelMediaRefId, parseChannelMedia,
  isValidMessagePosition, channelVisibilityScope, isReservedAnnotationNamespace,
  QUESTIONNAIRE_STATE_ANNOTATION_NAMESPACE, questionnaireStateOf, sha256Hex, SYSTEM_ANNOTATION_AUTHOR,
  type ChannelMemberPresence, type QuestionnaireState,
} from "@xmatrix/protocol";
import {
  checkLockedPatchCandidate, decideQuestionnaireSettlement, filterValidSha256Hashes,
  planAcknowledgeSequence, planAnnotationMutationJson, planAttachmentMutationJson,
  planDocumentPatchBatchOrder, planMessageHistoryQuery, planReactionMutationJson,
  planSenderSnapshotRepairs, projectInlineMediaSizesJson, validateAttachmentAuthorityRow,
  validateSearchCandidatesInput, verifyLockedSenderRepairCandidatesJson,
} from "#mbt/page_message_control";
import { ActiveInstanceLimitError, loadChannelInstanceRecords, readChannelInstances, type AgentInstanceRecord } from "./channel-agent-presence.js";
import { PostgresChannelSpaceDirectory } from "./placement.js";
import { mirrorLegacyDocumentCommentInTx, syncBlockAttachmentsInTx } from "./document-comment-control.js";
import { serializeFreshInkCursorRow, upsertDeliveryCursorWithFreshInk, validateFreshInkAckInput } from "./fresh-ink-cursor.js";
import type { DatabaseTransaction } from "./contracts.js";
import { storeSpaceCommandReplay } from "./command-replay.js";
import { writeOutbox } from "./outbox.js";
import { catalogPrincipalContextCte, catalogReadChannelPredicateFromContext, channelCapabilityCte, requireChannelCapability, requireAuthorizedChannel } from "./channel-capability-policy.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import { normalizeDocumentRecoveryOpIds, querySettledDocumentRecoveryOps, readReadableChannelBlockRow, settleDocumentRecoveryOpsInTx } from "./document-settled-ops.js";
import { storedMessagePreview } from "./message-preview.js";
import { buildSingleChannelHistoryQuery } from "./message-history-query.js";
import { hydrateHistoryAttachmentVersions } from "./message-history-attachments.js";
import { hydrateTombstoneSenders } from "./message-history-tombstone-senders.js";
import { serializeMessageRow } from "./message-row.js";
import { listStoredBlockRevisions } from "./block-revision-control.js";
import type { BlockRevisionRecord } from "./block-store.js";
import { bumpChannelContentRevision, parseContentRevision } from "./message-move.js";
import { editMutationPayload } from "./message-edited-since.js";
import { SYNC_PROFILE_BLOCK_VERSION, type PostgresDocumentPatchBatchInput, type PostgresDocumentPatchBatchResult } from "./message-document-patch.js";
import { editRequiresRuntimeNewWorkLock, prepareEditInvocationTargetsJson } from "./message-invocation-selections.js";
import {
  maybeAbortMessageSummonDispatchesOnTombstoneInTx,
  maybeSyncMessageSummonDispatchesOnEditInTx,
} from "./message-summon-dispatches.js";
import {
  IDEMPOTENCY_TTL_MS, MAX_HISTORY_PAGE, MAX_OUTLINE_CANDIDATE_SCAN, MAX_SEARCH_CANDIDATE_PAGE,
  MESSAGE_MUTATION_ACCESS, activeMessagePlacement, applyMessageEditRowUpdate, applyMessageRestoreRowUpdate,
  applyMessageTombstoneRowUpdate, assertRecallUndoAuthor, attachmentNamesOf, bounded, channelRequest,
  digest, finalizeMutation, iso, liveChannelAudience, liveRecipientUserIds, messageCapabilityError,
  messageChannelCapability, messageIdentity, messageLiveRouting, messageMutation, messageScope,
  mutableMessage, mutableMessagesBatch, mutationReplay, nonnegative, normalizeMessageCreateEvent,
  normalizeMessageCreateEventsBatch, optionalMutationLiveRouting, positive, preparedDigests,
  putMessageAnnotation, recordMessageBlockRevision, remainingAttention, requireBlockHomeWriteCapability,
  requireMessageUpdate, serializeMessage, serializeThreadSummary, timestamp, writeMessageCollection,
  type ChannelLiveAudience, type HistoryPageRow, type MessageHistoryInput, type MessageHistoryPage,
  type MessageLiveRouting, type MessageOutlineCandidate, type MessageOutlineCandidatesInput,
  type MessagePrincipal, type MessageRow, type MessageSearchCandidate, type MessageSearchCandidatesInput,
  type MutableMessageRow, type PostgresMessageCollectionMutation, type PostgresMessageMutationBase,
  type PostgresMessagePlacement, type PostgresSenderSnapshotRepair, type PreparedPostgresMessageRecord,
  type ThreadSummaryRow,
} from "./message-control-shared.js";
import { PostgresMessageMutationRepository } from "./message-control-mutations.js";

export type { PostgresDocumentPatchBatchInput, PostgresDocumentPatchBatchResult, PostgresDocumentPatchOperation } from "./message-document-patch.js";
export { MessageAuthorityError } from "./message-authority-error.js";
export { MESSAGE_MUTATION_ACCESS, expireAppAuthoredMessages, isBillableMessage, normalizeMessageCreateEvent } from "./message-control-shared.js";
export type {
  AppendPostgresMessage, ChannelLiveAudience, MessageEditFamily, MessageHistoryInput, MessageHistoryPage,
  MessageLiveRouting, MessageMutationAccess, MessageMutationFamily, MessageOutlineCandidate,
  MessageOutlineCandidatesInput, MessagePrincipal, MessageSearchCandidate, MessageSearchCandidatesInput,
  PostgresMessageAgentRunIdentity, PostgresMessageCollectionMutation, PostgresMessageMutationBase,
  PostgresMessagePlacement, PostgresMessageSenderIdentity, PostgresMessageSequenceReservation,
  PostgresSenderSnapshotRepair, PreparedPostgresMessageAppend, PreparedPostgresMessageRecord,
} from "./message-control-shared.js";

function assertMsgCheck(check: { ok: boolean; error_code?: string; error_status: number; error_message?: string }): void {
  if (!check.ok) throw new MessageAuthorityError(check.error_code ?? "invalid_command", check.error_status, check.error_message ?? "Invalid message command");
}

export class PostgresMessageRepository extends PostgresMessageMutationRepository {
  async lockDocumentRevisionInTx(transaction: DatabaseTransaction, spaceId: string, channelId: string, expectedRevision?: number): Promise<number> {
    if (expectedRevision !== undefined && (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0)) {
      throw new MessageAuthorityError("invalid_command", 400, "expectedContentRevision is invalid");
    }
    const [revRow] = await transaction.query<QueryResultRow & { content_revision: string | number }>({
      name: "message_document_patch_revision_lock_v2",
      text: `WITH ch AS MATERIALIZED (SELECT channel_id FROM data.channels WHERE space_id = $1 AND channel_id = $2 FOR UPDATE),
        cc AS MATERIALIZED (SELECT content_revision FROM data.channel_content_counters WHERE space_id = $1 AND channel_id = $2 FOR UPDATE)
      SELECT (SELECT COUNT(*) FROM ch) AS ch_count, COALESCE((SELECT content_revision FROM cc), 0) AS content_revision`,
      values: [spaceId, channelId], maxRows: 1 });
    const currentRevision = Number(revRow?.content_revision ?? 0);
    if (expectedRevision !== undefined && currentRevision !== expectedRevision) {
      throw new MessageAuthorityError("revision_conflict", 409, "Document revision changed since you read it", false, "revision_conflict", { currentRevision, expectedRevision });
    }
    return currentRevision;
  }

  async applyDocumentPatchBatchInTx(transaction: DatabaseTransaction, input: Omit<PostgresDocumentPatchBatchInput, "requestId">): Promise<PostgresDocumentPatchBatchResult> {
    const spaceId = bounded(input.spaceId, "spaceId"), channelId = bounded(input.channelId, "channelId");
    const principal = input.principal, commandId = bounded(input.commandId, "commandId"), requestDigest = digest(input.requestDigest, "requestDigest");
    if (!Array.isArray(input.operations) || input.operations.length === 0) {
      throw new MessageAuthorityError("invalid_command", 400, "Document patch requires at least one operation");
    }
    const normalizedOps = input.operations.map((op) => ({
      ...op, messageId: bounded(op.messageId, "messageId"), expectedEntityVersion: positive(op.expectedEntityVersion, "expectedEntityVersion"),
    }));
    const orderPlan = planDocumentPatchBatchOrder(normalizedOps.map((op) => op.messageId));
    assertMsgCheck(orderPlan);
    const lockOrder = orderPlan.lock_order_indices.map((idx) => normalizedOps[idx]!);

    const replay = await mutationReplay(transaction, { spaceId, commandId, commandKind: "message-document-patch", requestDigest });
    if (replay) {
      const receipt = replay as unknown as PostgresDocumentPatchBatchResult;
      return input.includeLiveRouting ? { ...receipt, reused: true } : receipt;
    }
    if (input.expectedContentRevision !== undefined) {
      if (input.lockedContentRevision !== undefined) {
        if (!Number.isSafeInteger(input.expectedContentRevision) || input.expectedContentRevision < 0) {
          throw new MessageAuthorityError("invalid_command", 400, "expectedContentRevision is invalid");
        }
        if (input.lockedContentRevision !== input.expectedContentRevision) {
          throw new MessageAuthorityError("revision_conflict", 409, "Document revision changed since you read it", false, "revision_conflict", {
            currentRevision: input.lockedContentRevision, expectedRevision: input.expectedContentRevision,
          });
        }
      } else {
        await this.lockDocumentRevisionInTx(transaction, spaceId, channelId, input.expectedContentRevision);
      }
    }
    const batchChannelCapability = lockOrder.some((op) =>
      op.kind === "edit" && editRequiresRuntimeNewWorkLock({
        principalKind: principal.kind, launch: op.launch, invocationSelections: op.invocationSelections, nextBody: op.nextBody,
      })) ? "runtime_new_work" : "message_active_command";
    const lockedCandidates = await mutableMessagesBatch(transaction, {
      spaceId, channelId, principal,
      entries: lockOrder.map((op) => ({
        messageId: op.messageId,
        access: op.kind === "edit" ? MESSAGE_MUTATION_ACCESS["edit-message"]
          : op.kind === "restore" ? MESSAGE_MUTATION_ACCESS["block-undo"]
            : op.escalatedAuthorOnly === true ? "author" : MESSAGE_MUTATION_ACCESS["recall-message"],
      })),
    }, true, batchChannelCapability);
    for (const op of lockOrder) {
      const candidate = lockedCandidates.get(op.messageId)!;
      await requireBlockHomeWriteCapability(transaction, spaceId, channelId, candidate, principal);
      const check = checkLockedPatchCandidate(op.kind, Number(candidate.entity_version), op.expectedEntityVersion,
        candidate.recalled_at !== null, candidate.payload_bundle_base64 !== null);
      assertMsgCheck(check);
      if (check.needs_clear_proof && op.kind === "restore") {
        const matched = await querySettledDocumentRecoveryOps(transaction, { spaceId, docId: channelId, opIds: [bounded(op.transactionClearProofOpId, "transactionClearProofOpId")] });
        if (matched.length === 0) assertRecallUndoAuthor(candidate, principal);
      }
    }

    const batchCommittedAt = new Date().toISOString();
    const opResults: Record<string, unknown>[] = [];
    const batchMutations: { messageId: string; entityVersion: number; mutationKind: "edit" | "recall"; mutationJson: string; outboxId: string; resultJson: string; now: string }[] = [];
    for (const op of normalizedOps) {
      const candidate = lockedCandidates.get(op.messageId)!;
      const expectedVersion = op.expectedEntityVersion, entityVersion = expectedVersion + 1;
      const now = op.kind === "edit" || op.kind === "restore" ? timestamp(op.editedAt, "editedAt")
        : op.occurredAt === undefined ? batchCommittedAt : timestamp(op.occurredAt, "occurredAt");
      let result: Record<string, unknown>, mutationPayload: Record<string, unknown>;
      let nextBody: string | null = null, nextPayloadBundleBase64: string | null = null, nextContentHash: string;

      if (op.kind === "edit" || op.kind === "restore") {
        const { bodyHash, recordDigest, senderSnapshotDigest } = preparedDigests(op.prepared);
        if (op.kind === "edit") {
          const agentInvocationTargetsJson = await prepareEditInvocationTargetsJson(transaction, {
            spaceId, channelId, principal, entityVersion, bodyHash, nextBodyText: typeof op.nextBody === "string" ? op.nextBody : "",
            existingTargetsJson: candidate.agent_invocation_targets_json,
            ...(op.launch !== undefined ? { launch: op.launch } : {}),
            ...(op.invocationSelections !== undefined ? { invocationSelections: op.invocationSelections } : {}),
          });
          await applyMessageEditRowUpdate(transaction, { spaceId, channelId, messageId: op.messageId, expectedVersion, entityVersion,
            bodyHash, senderSnapshotDigest, recordDigest, now, prepared: op.prepared, nextBody: op.nextBody,
            ...(agentInvocationTargetsJson !== undefined ? { agentInvocationTargetsJson } : {}) });
          await maybeSyncMessageSummonDispatchesOnEditInTx(transaction, {
            spaceId, channelId, messageId: op.messageId, principal, entityVersion, bodyHash,
            previousBody: op.previousBody, nextBody: op.nextBody,
            ...(op.launch !== undefined ? { launch: op.launch } : {}),
            existingTargetsJson: candidate.agent_invocation_targets_json,
            ...(agentInvocationTargetsJson !== undefined ? { nextTargetsJson: agentInvocationTargetsJson } : {}),
            now,
          });
        } else {
          await applyMessageRestoreRowUpdate(transaction, { spaceId, channelId, messageId: op.messageId, expectedVersion, entityVersion,
            bodyHash, senderSnapshotDigest, recordDigest, now, prepared: op.prepared, nextBody: op.nextBody });
        }
        if (op.nextAttachments !== undefined) {
          await syncBlockAttachmentsInTx(transaction, { spaceId, channelId, messageId: op.messageId, attachments: op.nextAttachments,
            ownerUserId: principal.kind === "user" ? principal.id : null, now });
        }
        nextBody = op.nextBody ?? null;
        nextPayloadBundleBase64 = op.prepared.payloadBundleBase64;
        nextContentHash = bodyHash;
        mutationPayload = op.kind === "edit" ? editMutationPayload(recordDigest, bodyHash, op) : { restored: true, recordDigest, bodyHash };
        result = { kind: op.kind, messageId: op.messageId, channelId, sequence: Number(candidate.timeline_sequence), entityVersion,
          editedAt: now, committedAt: now, bodyHash, senderSnapshotDigest, recordDigest,
          ...(op.nextAttachments !== undefined ? { attachments: op.nextAttachments } : {}) };
      } else {
        const redactedContentHash = digest(op.redactedContentHash, "redactedContentHash");
        await applyMessageTombstoneRowUpdate(transaction, { spaceId, channelId, messageId: op.messageId, expectedVersion, entityVersion,
          kind: "recall", now, redactedContentHash, clearAttachments: op.clearAttachments === true });
        await maybeAbortMessageSummonDispatchesOnTombstoneInTx(transaction, {
          channelId, messageId: op.messageId, existingTargetsJson: candidate.agent_invocation_targets_json,
          previousBody: op.previousBody, now,
        });
        nextContentHash = redactedContentHash;
        mutationPayload = { redacted: true };
        result = { kind: "recall", messageId: op.messageId, channelId, spaceId,
          visibilityScopeId: channelVisibilityScope({ mode: candidate.channel_mode, channelId, spaceId }),
          sequence: Number(candidate.timeline_sequence), entityVersion, committedAt: now, recalledAt: now };
      }
      if (op.recordBlockRevision === true) {
        await recordMessageBlockRevision(transaction, { spaceId, channelId, messageId: op.messageId, expectedVersion, principal }, candidate, {
          entityVersion, kind: op.kind === "restore" ? "restore" : op.kind, previousBody: op.previousBody ?? null,
          nextBody, nextPayloadBundleBase64, nextContentHash, sourceExecutionId: op.sourceExecutionId ?? null, now });
      }
      batchMutations.push({
        messageId: op.messageId, entityVersion, mutationKind: op.kind === "restore" ? "edit" : op.kind,
        mutationJson: JSON.stringify(mutationPayload), outboxId: `message:${spaceId}:${op.messageId}:${entityVersion}`,
        resultJson: JSON.stringify(result), now,
      });
      opResults.push(result);
    }

    await normalizeMessageCreateEventsBatch(transaction, { spaceId, channelId, messageIds: batchMutations.map((e) => e.messageId) });
    const baseReceiptJson = JSON.stringify({ channelId, spaceId, committedAt: batchCommittedAt, operations: opResults });
    const expiresAt = new Date(Date.parse(batchCommittedAt) + IDEMPOTENCY_TTL_MS).toISOString();
    const [finalizeRow] = await transaction.query<{ content_revision: string | number }>({
      name: "message_document_patch_finalize_v1",
      text: `WITH items AS (
          SELECT message_id, entity_version, mutation_kind, mutation_json, outbox_id, result_json, occurred_at
          FROM unnest($3::text[], $4::int[], $5::text[], $6::jsonb[], $7::text[], $8::jsonb[], $9::timestamptz[])
            AS t(message_id, entity_version, mutation_kind, mutation_json, outbox_id, result_json, occurred_at)
        ), ledger AS (
          INSERT INTO data.message_mutations (space_id, channel_id, message_id, entity_version, mutation_kind, mutation_json, actor_kind, actor_id, occurred_at)
          SELECT $1, $2, i.message_id, i.entity_version, i.mutation_kind, i.mutation_json, $10, $11, i.occurred_at FROM items i
        ), outbox AS (
          INSERT INTO data.outbox (outbox_id, space_id, topic, aggregate_kind, aggregate_id, aggregate_sequence, payload_json, status, attempts, available_at, lease_until, created_at, updated_at)
          SELECT i.outbox_id, $1, 'message', 'message', i.message_id, i.entity_version, i.result_json, 'pending', 0, i.occurred_at, NULL, i.occurred_at, i.occurred_at FROM items i
        ), rev AS (
          INSERT INTO data.channel_content_counters (space_id, channel_id, content_revision, updated_at) VALUES ($1, $2, 1, $12)
          ON CONFLICT (space_id, channel_id) DO UPDATE SET
            content_revision = data.channel_content_counters.content_revision + EXCLUDED.content_revision, updated_at = EXCLUDED.updated_at
          RETURNING content_revision
        ), doc_head AS (
          INSERT INTO data.channel_documents (space_id, channel_id, content_revision, updated_at) SELECT $1, $2, rev.content_revision, $12 FROM rev
          ON CONFLICT (space_id, channel_id) DO UPDATE SET
            content_revision = GREATEST(data.channel_documents.content_revision, EXCLUDED.content_revision),
            updated_at = GREATEST(data.channel_documents.updated_at, EXCLUDED.updated_at)
        ), replay AS (
          INSERT INTO data.idempotency_keys (space_id, idempotency_key, command_kind, request_digest, result_json, commit_sequence, created_at, expires_at)
          SELECT $1, $13, 'message-document-patch', $14, $15::jsonb || jsonb_build_object('contentRevision', rev.content_revision), NULL, $12, $16 FROM rev
        ) SELECT content_revision FROM rev`,
      values: [
        spaceId, channelId, batchMutations.map((e) => e.messageId), batchMutations.map((e) => e.entityVersion),
        batchMutations.map((e) => e.mutationKind), batchMutations.map((e) => e.mutationJson), batchMutations.map((e) => e.outboxId),
        batchMutations.map((e) => e.resultJson), batchMutations.map((e) => e.now), principal.kind, principal.id,
        batchCommittedAt, commandId, requestDigest, baseReceiptJson, expiresAt,
      ], maxRows: 1 });
    const contentRevision = parseContentRevision(finalizeRow?.content_revision);
    if (input.settledClearProofOpIds?.length) {
      await settleDocumentRecoveryOpsInTx(transaction, {
        spaceId, docId: channelId, opIds: normalizeDocumentRecoveryOpIds(input.settledClearProofOpIds),
        appliedVersion: contentRevision ?? 1, allowInsert: true });
    }
    const storedReceipt: PostgresDocumentPatchBatchResult = {
      channelId, spaceId, committedAt: batchCommittedAt, ...(contentRevision !== undefined ? { contentRevision } : {}), operations: opResults };
    const liveRouting = await optionalMutationLiveRouting(transaction, spaceId, channelId, principal, input.includeLiveRouting);
    return { ...storedReceipt, ...(liveRouting !== undefined ? { liveRouting } : {}) };
  }

  async applyDocumentPatchBatch(input: PostgresDocumentPatchBatchInput): Promise<PostgresDocumentPatchBatchResult> {
    const scope = messageScope(input);
    return this.retryInSpace(scope.requestId, "message.document-patch", scope.spaceId, (transaction) =>
      this.applyDocumentPatchBatchInTx(transaction, { ...input, spaceId: scope.spaceId, channelId: scope.channelId, principal: scope.principal }));
  }

  async listBlockRevisions(input: { requestId: string; spaceId: string; channelId: string; blockId: string;
    principal: MessagePrincipal; limit?: number }): Promise<{
      blockId: string; channelId: string; homeContainerId: string; currentVersion: number; recalledAt: string | null; revisions: BlockRevisionRecord[];
    }> {
    const { requestId, spaceId, channelId, principal } = messageScope(input), blockId = bounded(input.blockId, "blockId");
    const limit = Math.min(Math.max(1, Math.trunc(input.limit ?? 20)), 50);
    return this.inSpaceSingleReadStatements(requestId, "message.block-revisions", spaceId, async (transaction) => {
      const { row, homeContainerId } = await readReadableChannelBlockRow<MutableMessageRow>(transaction, { spaceId, channelId, blockId, principal });
      return { blockId, channelId, homeContainerId, currentVersion: Number(row.entity_version), recalledAt: iso(row.recalled_at),
        revisions: await listStoredBlockRevisions(transaction, { spaceId, blockId, limit }) };
    });
  }

  async readBlockUndoTarget(input: { requestId: string; spaceId: string; channelId: string; blockId: string;
    principal: MessagePrincipal; targetRevision?: number }): Promise<{
      candidate: Record<string, unknown>; homeContainerId: string; currentVersion: number;
      currentRevision: BlockRevisionRecord | null; targetRevision: BlockRevisionRecord | null;
    }> {
    const { requestId, spaceId, channelId, principal } = messageScope(input), blockId = bounded(input.blockId, "blockId");
    return this.inSpace(requestId, "message.block-undo-preflight", spaceId, async (transaction) => {
      const row = await mutableMessage(transaction, { spaceId, channelId, messageId: blockId, principal }, false, MESSAGE_MUTATION_ACCESS["block-undo"]);
      assertRecallUndoAuthor(row, principal);
      const homeContainerId = typeof row.home_container_id === "string" && row.home_container_id.length > 0 ? row.home_container_id : row.channel_id;
      if (homeContainerId !== channelId) {
        await requireChannelCapability(transaction, { spaceId, channelId: homeContainerId, principal, capability: "message_active_command_preflight",
          error: () => new MessageAuthorityError("forbidden", 403, "Principal lacks write permission on block home container") });
      }
      const revisions = await listStoredBlockRevisions(transaction, { spaceId, blockId, limit: input.targetRevision !== undefined ? 50 : 2 });
      return {
        candidate: serializeMessageRow(row, iso), homeContainerId, currentVersion: Number(row.entity_version),
        currentRevision: revisions[0] ?? null,
        targetRevision: input.targetRevision !== undefined ? revisions.find((r) => r.revision === input.targetRevision) ?? null : revisions[1] ?? null,
      };
    });
  }

  async undoBlockRevision(input: PostgresMessageMutationBase & { prepared: PreparedPostgresMessageRecord; restoredAt: string;
    targetRevisionNumber: number; previousBody: string | null; restoredBody: string | null }): Promise<Record<string, unknown>> {
    const mutation = messageMutation(input);
    const { spaceId, channelId, principal, commandId, messageId, expectedVersion, requestDigest } = mutation;
    const now = timestamp(input.restoredAt, "restoredAt");
    return this.inSpace(mutation.requestId, "message.block-undo", spaceId, async (transaction) => {
      const replay = await mutationReplay(transaction, { spaceId, commandId, commandKind: "message-undo", requestDigest });
      if (replay) return replay;
      const candidate = await mutableMessage(transaction, { spaceId, channelId, messageId, principal }, true, MESSAGE_MUTATION_ACCESS["block-undo"]);
      assertRecallUndoAuthor(candidate, principal);
      const homeContainerId = await requireBlockHomeWriteCapability(transaction, spaceId, channelId, candidate, principal);
      if (Number(candidate.entity_version) !== expectedVersion) {
        throw new MessageAuthorityError("block_undo_conflict", 409, `Block ${messageId} was concurrently modified (current v${candidate.entity_version}, expected v${expectedVersion})`);
      }
      const entityVersion = expectedVersion + 1;
      const { bodyHash, recordDigest, senderSnapshotDigest } = preparedDigests(input.prepared);
      const updated = await transaction.query({
        name: "message_block_undo_update_v1",
        text: `WITH updated AS (
          UPDATE data.messages SET entity_version = $4, invocation_input_version = $4,
              content_hash = $5, payload_kind = 'hot-inline', payload_ref = $16,
              edited_at = $6, recalled_at = NULL, updated_at = $6, codec_id = $7,
              payload_schema_version = $8, field_presence_base64 = $9, payload_bundle_base64 = $10,
              body_hash = $5, sender_snapshot_digest = $11, record_digest = $12,
              record_encoded_bytes = $13, preview_json = $15::jsonb
            WHERE space_id = $1 AND channel_id = $2 AND message_id = $3 AND entity_version = $14
            RETURNING space_id, channel_id, message_id, container_kind,
              COALESCE(position, lpad(timeline_sequence::text, 19, '0')) AS eff_pos,
              timeline_sequence, message_kind, entity_version, author_kind, author_id, attachments_json, created_at
        ), doc_block AS (
          INSERT INTO data.channel_document_blocks
            (space_id, channel_id, block_id, position, legacy_sequence, block_kind, body,
             entity_version, author_kind, author_id, attachments_json, metadata_json, media_refs_json, archived_at, created_at, updated_at)
          SELECT updated.space_id, updated.channel_id, updated.message_id, updated.eff_pos, updated.timeline_sequence,
            CASE WHEN updated.message_kind = 'xmatrix.message.text' THEN 'prose' ELSE updated.message_kind END,
            COALESCE($17::text, ''), updated.entity_version, updated.author_kind, updated.author_id,
            updated.attachments_json, COALESCE($18::jsonb, '{}'::jsonb), '[]'::jsonb, NULL,
            LEAST(updated.created_at, $6::timestamptz), $6::timestamptz
          FROM updated WHERE updated.container_kind = 'channel'
          ON CONFLICT (space_id, channel_id, block_id) DO UPDATE SET
            position = EXCLUDED.position, legacy_sequence = COALESCE(EXCLUDED.legacy_sequence, data.channel_document_blocks.legacy_sequence),
            block_kind = EXCLUDED.block_kind, body = CASE WHEN $17::text IS NOT NULL THEN EXCLUDED.body ELSE data.channel_document_blocks.body END,
            metadata_json = COALESCE($18::jsonb, data.channel_document_blocks.metadata_json),
            entity_version = EXCLUDED.entity_version, archived_at = NULL,
            updated_at = GREATEST(data.channel_document_blocks.updated_at, EXCLUDED.updated_at)
        ) SELECT message_id FROM updated`,
        values: [
          spaceId, channelId, messageId, entityVersion, bodyHash, now, input.prepared.codecId, input.prepared.payloadSchemaVersion,
          input.prepared.fieldPresenceBase64, input.prepared.payloadBundleBase64, senderSnapshotDigest, recordDigest,
          input.prepared.recordEncodedBytes, expectedVersion, storedMessagePreview(input.prepared.preview), `inline:${bodyHash}`,
          input.prepared.document?.body ?? input.restoredBody ?? null,
          input.prepared.document ? JSON.stringify(input.prepared.document.metadata ?? {}) : null,
        ], maxRows: 1 });
      requireMessageUpdate(updated);
      await recordMessageBlockRevision(transaction, mutation, candidate, {
        entityVersion, kind: "restore", previousBody: input.previousBody, nextBody: input.restoredBody,
        nextPayloadBundleBase64: input.prepared.payloadBundleBase64, nextContentHash: bodyHash, basedOnRevision: input.targetRevisionNumber, now });
      const result = { messageId, channelId, homeContainerId, sequence: Number(candidate.timeline_sequence), entityVersion,
        restoredFromRevision: input.targetRevisionNumber, editedAt: now, committedAt: now, bodyHash, senderSnapshotDigest, recordDigest };
      const contentRevision = await finalizeMutation(transaction, {
        spaceId, channelId, messageId, commandId, commandKind: "message-undo", requestDigest, entityVersion,
        mutationKind: "edit", mutation: { restoredFromRevision: input.targetRevisionNumber, recordDigest }, principal, result, now });
      return contentRevision !== undefined ? { ...result, contentRevision } : result;
    });
  }

  async mutateCollection(input: PostgresMessageCollectionMutation): Promise<Record<string, unknown>> {
    const mutation = messageMutation(input);
    const { spaceId, channelId, principal, commandId, messageId, expectedVersion, requestDigest } = mutation;
    const commandKind = input.kind === "document-comment" ? ("document-comment-annotation" as const) : (`message-${input.kind}` as const);
    const access = input.kind === "document-comment" && input.action === "remove"
      ? MESSAGE_MUTATION_ACCESS["recall-message"] : MESSAGE_MUTATION_ACCESS[commandKind];
    return this.mutateMessage(mutation, commandKind, commandKind, access, async (transaction, candidate) => {
      const now = new Date().toISOString(), entityVersion = expectedVersion + 1;
      let column: "reactions_json" | "annotations_json" | "attachments_json";
      let collection: Record<string, unknown>[];
      let result: Record<string, unknown>;
      if (input.kind === "reaction") {
        column = "reactions_json";
        const emoji = bounded(input.emoji, "emoji", 80), reactorLabel = bounded(input.reactorLabel, "reactorLabel");
        const plan = planReactionMutationJson(JSON.stringify(candidate.reactions_json ?? []), emoji, reactorLabel, principal.kind, principal.id, messageId, channelId);
        collection = JSON.parse(plan.collection_json) as Record<string, unknown>[];
        if (plan.added) {
          await transaction.query({ name: "message_reaction_upsert_v2",
            text: `INSERT INTO data.message_reactions (space_id, channel_id, message_id, emoji, reactor_kind, reactor_user_id, reactor_label, created_at, updated_at)
              VALUES ($1,$2,$3,$4,$8,$5,$6,$7,$7)
              ON CONFLICT (space_id, message_id, emoji, reactor_user_id) DO UPDATE SET
                reactor_kind = EXCLUDED.reactor_kind, reactor_label = EXCLUDED.reactor_label, updated_at = EXCLUDED.updated_at`,
            values: [spaceId, channelId, messageId, emoji, principal.id, reactorLabel, now, principal.kind], maxRows: 0 });
          await transaction.query({ name: "message_reaction_attention_respond_v1",
            text: `WITH responded AS (
                UPDATE data.message_attention SET awaiting_response=FALSE
                WHERE space_id=$1 AND subject_id=$2 AND channel_id=$3 AND message_id=$4 AND awaiting_response RETURNING 1
              ) INSERT INTO data.message_attention_revisions (space_id,subject_id,channel_id,revision,updated_at)
              SELECT $1,$2,$3,1,$5 WHERE EXISTS (SELECT 1 FROM responded)
              ON CONFLICT (space_id,subject_id,channel_id) DO UPDATE SET
                revision=data.message_attention_revisions.revision+1, updated_at=EXCLUDED.updated_at`,
            values: [spaceId, `${principal.kind}:${principal.id}`, channelId, messageId, now], maxRows: 0 });
        } else {
          await transaction.query({ name: "message_reaction_remove_v2",
            text: `DELETE FROM data.message_reactions WHERE space_id = $1 AND message_id = $2
              AND emoji = $3 AND reactor_user_id = $4 AND COALESCE(reactor_kind, 'user') = $5`,
            values: [spaceId, messageId, emoji, principal.id, principal.kind], maxRows: 0 });
        }
        result = JSON.parse(plan.result_json) as Record<string, unknown>;
      } else if (input.kind === "annotation" || input.kind === "document-comment") {
        column = "annotations_json";
        const annotationId = bounded(input.annotationId, "annotationId");
        const rawAnn = candidate.annotations_json as Record<string, unknown>[];
        const existingEntry = rawAnn.find((e) => e.id === annotationId);
        const existingReserved = existingEntry ? isReservedAnnotationNamespace(String(existingEntry.namespace ?? "")) : false;
        const incomingReserved = input.kind === "annotation" && input.action !== "remove" && typeof input.namespace === "string"
          ? isReservedAnnotationNamespace(input.namespace) : false;
        const plan = planAnnotationMutationJson(
          input.kind, input.action ?? "put", principal.kind, JSON.stringify(rawAnn), annotationId,
          input.kind === "document-comment" ? input.expectedAnnotationVersion : 0,
          CHANNEL_DOCUMENT_COMMENT_NAMESPACE, existingReserved, incomingReserved,
        );
        assertMsgCheck(plan);
        collection = JSON.parse(plan.collection_json) as Record<string, unknown>[];
        if (plan.is_remove) {
          await transaction.query({ name: "message_annotation_remove_v1",
            text: "DELETE FROM data.message_annotations WHERE space_id = $1 AND annotation_id = $2", values: [spaceId, annotationId], maxRows: 0 });
          if (input.kind === "document-comment") {
            await transaction.query({ name: "document_comment_mirror_remove_v1",
              text: "DELETE FROM data.document_comments WHERE space_id=$1 AND channel_id=$2 AND comment_id=$3 AND NOT cross_source",
              values: [spaceId, channelId, annotationId], maxRows: 0 });
          }
          result = { annotationId, messageId, channelId, removed: true };
        } else {
          const namespace = input.kind === "document-comment" ? CHANNEL_DOCUMENT_COMMENT_NAMESPACE : bounded(input.namespace, "namespace", 160);
          const authorLabel = bounded(input.authorLabel ?? principal.id, "authorLabel");
          result = await putMessageAnnotation(transaction, "message_annotation_upsert_v1", {
            spaceId, channelId, messageId, annotationId, namespace, collection, index: plan.existing_index,
            authorUserId: principal.id, authorLabel, payload: input.payload ?? {}, now });
          if (input.kind === "document-comment") {
            const payload = input.payload ?? {};
            await mirrorLegacyDocumentCommentInTx(transaction, {
              spaceId, channelId, commentId: annotationId, anchorBlockId: messageId,
              endBlockId: typeof payload.endChunkId === "string" && payload.endChunkId || messageId, payload,
              status: payload.status === "resolved" || payload.status === "resolving" ? payload.status : "open",
              authorUserId: principal.id, authorLabel, version: input.expectedAnnotationVersion + 1, now });
          }
        }
      } else {
        column = "attachments_json";
        const removeId = input.action === "remove" ? bounded(input.attachmentId, "attachmentId") : "";
        const rawSealed = input.action !== "remove" && Array.isArray(input.sealedAttachments) ? input.sealedAttachments : null;
        const sealedBounded: Array<Record<string, unknown> & { id: string }> = rawSealed
          ? rawSealed.map((att) => ({ ...att, id: bounded(att.id, "attachment.id") }))
          : [];
        const plan = planAttachmentMutationJson(input.action ?? "add", JSON.stringify(candidate.attachments_json ?? []), removeId, JSON.stringify(sealedBounded), rawSealed !== null);
        assertMsgCheck(plan);
        collection = JSON.parse(plan.collection_json) as Record<string, unknown>[];
        if (plan.is_remove) {
          await transaction.query({ name: "message_attachment_remove_v1",
            text: `DELETE FROM data.message_attachment_refs WHERE space_id = $1 AND message_id = $2 AND attachment_id = $3`,
            values: [spaceId, messageId, removeId], maxRows: 0 });
        } else {
          const upserts = JSON.parse(plan.upserts_json) as Array<{ id: string; residualJson: string | null }>;
          for (let i = 0; i < sealedBounded.length; i++) {
            const att = sealedBounded[i]!, residualJson = upserts[i]?.residualJson ?? null;
            await transaction.query({ name: "message_attachment_upsert_v1",
              text: `INSERT INTO data.message_attachment_refs
                (space_id, attachment_id, message_id, channel_id, owner_user_id, object_key,
                 content_hash, encoded_bytes, mime_type, name, presentation_residual_json, version, created_at, updated_at)
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,1,$12,$12)`,
              values: [spaceId, att.id, messageId, channelId,
                input.attachmentOwnerUserId ? bounded(input.attachmentOwnerUserId, "attachmentOwnerUserId") : principal.kind === "user" ? principal.id : null,
                bounded(att.objectKey, "attachment.objectKey", 2_000), digest(att.contentHash, "attachment.contentHash"),
                positive(att.size, "attachment.size"), bounded(att.mimeType, "attachment.mimeType"),
                bounded(att.name, "attachment.name", 1_000), residualJson, now], maxRows: 0 });
          }
        }
        result = { messageId, channelId, entityVersion, attachments: collection };
      }
      await writeMessageCollection(transaction, `message_${input.kind}_collection_update_v1`, {
        spaceId, channelId, messageId, column,
        invocationInputVersion: input.kind === "reaction" ? "COALESCE(invocation_input_version,$7)" : "$5",
        collection, entityVersion, expectedVersion, now });
      await finalizeMutation(transaction, {
        spaceId, channelId, messageId, commandId, commandKind, requestDigest, entityVersion,
        mutationKind: input.kind === "document-comment" ? "annotation" : input.kind, mutation: result, principal, result, now });
      return result;
    });
  }

  async settleQuestionnaire(input: {
    requestId: string; spaceId: string; channelId: string; messageId: string; settlement: QuestionnaireState;
    participant?: MessagePrincipal; answerRoute?: (payload: string | null) => QuestionnaireAnswerRoute | undefined;
    askedByInstanceId?: string; requestDigest: string;
  }): Promise<{ state: QuestionnaireState; changed: boolean; wake?: QuestionnaireWake } | null> {
    const { requestId, spaceId, channelId } = channelRequest(input), messageId = bounded(input.messageId, "messageId");
    const commandKind = "message-questionnaire-settle", principal = { kind: "system" as const, id: "xmatrix" };
    return this.retryInSpace(requestId, commandKind, spaceId, async (transaction) => {
      if (input.participant) await messageChannelCapability(transaction, { spaceId, channelId, principal: input.participant }, "message_active_command");
      const [candidate] = await transaction.query<MutableMessageRow>({ name: "message_questionnaire_candidate_v1",
        text: `SELECT m.* FROM data.messages m WHERE m.space_id = $1 AND m.channel_id = $2
          AND m.message_id = $3 AND m.deleted_at IS NULL AND m.recalled_at IS NULL LIMIT 1 FOR UPDATE`,
        values: [spaceId, channelId, messageId], maxRows: 1 });
      const collection = candidate ? structuredClone(candidate.annotations_json) as Record<string, unknown>[] : [];
      const settled = candidate ? questionnaireStateOf(collection) : undefined;
      const route = candidate && !settled && input.settlement.state === "answered" && candidate.author_kind === "agent"
        ? input.answerRoute?.(candidate.payload_bundle_base64) : undefined;
      const decision = decideQuestionnaireSettlement(Boolean(candidate), input.askedByInstanceId !== undefined, input.askedByInstanceId ?? "",
        candidate?.author_kind ?? "", candidate?.author_id ?? "", Boolean(settled), input.settlement.state, Boolean(route));
      if (decision.action === "null") return null;
      if (decision.action === "settled") return { state: settled!, changed: false };
      const now = new Date().toISOString(), expectedVersion = Number(candidate!.entity_version), entityVersion = expectedVersion + 1;
      const annotation = await putMessageAnnotation(transaction, "message_questionnaire_annotation_upsert_v1", {
        spaceId, channelId, messageId, annotationId: `questionnaire:${messageId}`.slice(0, 200),
        namespace: QUESTIONNAIRE_STATE_ANNOTATION_NAMESPACE, collection, index: -1,
        authorUserId: SYSTEM_ANNOTATION_AUTHOR, authorLabel: "xMatrix", payload: input.settlement, now });
      await writeMessageCollection(transaction, "message_questionnaire_collection_update_v1", {
        spaceId, channelId, messageId, column: "annotations_json", invocationInputVersion: null, collection, entityVersion, expectedVersion, now });
      await finalizeMutation(transaction, {
        spaceId, channelId, messageId, entityVersion, requestDigest: digest(input.requestDigest, "requestDigest"),
        commandId: `questionnaire-settle:${messageId}:${entityVersion}`.slice(0, 200), commandKind, mutationKind: "annotation",
        mutation: annotation, principal, result: annotation, now });
      await transaction.query({ name: "message_questionnaire_wait_end_v1",
        text: `WITH ended AS (
            UPDATE data.message_attention SET awaiting_response=FALSE
            WHERE space_id=$1 AND channel_id=$2 AND message_id=$3 AND awaiting_response RETURNING subject_id
          ) INSERT INTO data.message_attention_revisions (space_id,subject_id,channel_id,revision,updated_at)
          SELECT DISTINCT $1,subject_id,$2,1,$4::timestamptz FROM ended
          ON CONFLICT (space_id,subject_id,channel_id) DO UPDATE SET
            revision=data.message_attention_revisions.revision+1, updated_at=EXCLUDED.updated_at`,
        values: [spaceId, channelId, messageId, now], maxRows: 0 });
      const wake = route && await enqueueQuestionnaireAnswer(transaction, {
        requestId, spaceId, channelId, messageId, route, answers: input.settlement.answers ?? {}, now });
      return { state: input.settlement, changed: true, ...(wake ? { wake } : {}) };
    });
  }

  async annotateAsSystem(input: { requestId: string; spaceId: string; channelId: string; messageId: string;
    namespace: string; annotationId: string; payload: Record<string, unknown>; requestDigest: string }): Promise<Record<string, unknown> | null> {
    return this.patchSystemAnnotation({ ...input, transform: () => input.payload });
  }

  async patchSystemAnnotation(input: { requestId: string; spaceId: string; channelId: string; messageId: string;
    namespace: string; annotationId: string; requestDigest?: string;
    transform: (previousPayload: Record<string, unknown> | undefined) => Record<string, unknown> | null }): Promise<Record<string, unknown> | null> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    const messageId = bounded(input.messageId, "messageId"), namespace = bounded(input.namespace, "namespace", 160);
    if (!isReservedAnnotationNamespace(namespace)) throw new MessageAuthorityError("invalid_command", 400, "A system annotation needs a reserved namespace");
    const annotationId = bounded(input.annotationId, "annotationId");
    const explicitDigest = input.requestDigest ? digest(input.requestDigest, "requestDigest") : undefined;
    const principal = { kind: "system" as const, id: "xmatrix" };
    return this.retryInSpace(requestId, "message.system-annotation", spaceId, async (transaction) => {
      const [candidate] = await transaction.query<MutableMessageRow>({ name: "message_system_annotation_candidate_v1",
        text: `SELECT m.* FROM data.messages m WHERE m.space_id = $1 AND m.channel_id = $2
          AND m.message_id = $3 AND m.deleted_at IS NULL AND m.recalled_at IS NULL LIMIT 1 FOR UPDATE`,
        values: [spaceId, channelId, messageId], maxRows: 1 });
      if (!candidate) return null;
      const collection = structuredClone(candidate.annotations_json) as Record<string, unknown>[];
      const index = collection.findIndex((entry) => entry.id === annotationId);
      const previous = index >= 0 ? collection[index] : undefined;
      const previousPayload = previous?.payload && typeof previous.payload === "object" && !Array.isArray(previous.payload)
        ? previous.payload as Record<string, unknown> : undefined;
      const nextPayload = input.transform(previousPayload);
      if (!nextPayload || (previous && JSON.stringify(previous.payload) === JSON.stringify(nextPayload))) return null;
      const requestDigest = explicitDigest ?? await sha256Hex(JSON.stringify([namespace, messageId, nextPayload]));
      const now = new Date().toISOString(), expectedVersion = Number(candidate.entity_version), entityVersion = expectedVersion + 1;
      const annotation = await putMessageAnnotation(transaction, "message_system_annotation_upsert_v2", {
        spaceId, channelId, messageId, annotationId, namespace, collection, index, authorUserId: SYSTEM_ANNOTATION_AUTHOR, authorLabel: "xMatrix", payload: nextPayload, now });
      await writeMessageCollection(transaction, "message_system_annotation_collection_update_v1", {
        spaceId, channelId, messageId, column: "annotations_json", invocationInputVersion: null, collection, entityVersion, expectedVersion, now });
      await finalizeMutation(transaction, {
        spaceId, channelId, messageId, requestDigest, entityVersion,
        commandId: `system-annotation:${annotationId}:${entityVersion}`.slice(0, 200),
        commandKind: "message-system-annotation", mutationKind: "annotation", mutation: annotation, principal, result: annotation, now });
      return annotation;
    });
  }

  async repairSenderSnapshots(input: PostgresSenderSnapshotRepair): Promise<Record<string, unknown>> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    const commandId = bounded(input.commandId, "commandId"), requestDigest = digest(input.requestDigest, "requestDigest");
    const agentId = bounded(input.agentId, "agentId"), repairedAt = timestamp(input.repairedAt, "repairedAt");
    const normalizedRepairs = input.repairs.map((e) => ({
      ...e, messageId: bounded(e.messageId, "repairs.messageId"),
      expectedEntityVersion: positive(e.expectedEntityVersion, "repairs.expectedEntityVersion"),
      expectedRecordDigest: digest(e.expectedRecordDigest, "repairs.expectedRecordDigest"),
    }));
    const repairPlan = planSenderSnapshotRepairs(principal.kind, normalizedRepairs.map((e) => e.messageId));
    assertMsgCheck(repairPlan);
    const repairs = repairPlan.sorted_indices.map((i) => normalizedRepairs[i]!);
    return this.retryInSpace(requestId, "message.sender-repair", spaceId, async (transaction) => {
      const replay = await mutationReplay(transaction, { spaceId, commandId, commandKind: "message-sender-repair", requestDigest });
      if (replay) return replay;
      await messageChannelCapability(transaction, { spaceId, channelId, principal }, "message_maintenance_repair");
      const rows = await transaction.query<MutableMessageRow>({ name: "message_sender_repair_lock_v1",
        text: `SELECT * FROM data.messages WHERE space_id = $1 AND channel_id = $2
          AND message_id = ANY($3::text[]) AND deleted_at IS NULL ORDER BY message_id FOR UPDATE`,
        values: [spaceId, channelId, repairs.map((e) => e.messageId)], maxRows: repairs.length });
      if (!verifyLockedSenderRepairCandidatesJson(
        JSON.stringify(repairs.map((r) => ({ messageId: r.messageId, expectedEntityVersion: r.expectedEntityVersion, expectedRecordDigest: r.expectedRecordDigest }))),
        JSON.stringify(rows.map((r) => ({ message_id: r.message_id, author_kind: r.author_kind, author_id: r.author_id,
          entity_version: Number(r.entity_version), record_digest: r.record_digest, has_payload_bundle: Boolean(r.payload_bundle_base64) }))),
        agentId,
      )) {
        throw new MessageAuthorityError("sender_snapshot_repair_conflict", 409, "Agent sender repair no longer matches canonical block authorship");
      }
      const repaired: Record<string, unknown>[] = [];
      for (const repair of repairs) {
        const nextVersion = repair.expectedEntityVersion + 1, prepared = repair.prepared;
        const updated = await transaction.query({ name: "message_sender_repair_update_v1",
          text: `WITH updated AS (
            UPDATE data.messages SET entity_version = $4, invocation_input_version = $4, updated_at = $5,
              field_presence_base64 = $6, payload_bundle_base64 = $7, body_hash = $8,
              sender_snapshot_digest = $9, record_digest = $10, record_encoded_bytes = $11, preview_json = $14::jsonb
            WHERE space_id = $1 AND channel_id = $2 AND message_id = $3 AND entity_version = $12 AND record_digest = $13
            RETURNING space_id, channel_id, message_id, container_kind, entity_version, updated_at
          ), doc_block AS (${SYNC_PROFILE_BLOCK_VERSION}) SELECT message_id FROM updated`,
          values: [spaceId, channelId, repair.messageId, nextVersion, repairedAt, prepared.fieldPresenceBase64,
            prepared.payloadBundleBase64, digest(prepared.bodyHash, "prepared.bodyHash"),
            digest(prepared.senderSnapshotDigest, "prepared.senderSnapshotDigest"), digest(prepared.recordDigest, "prepared.recordDigest"),
            positive(prepared.recordEncodedBytes, "prepared.recordEncodedBytes"), repair.expectedEntityVersion,
            repair.expectedRecordDigest, storedMessagePreview(prepared.preview)], maxRows: 1 });
        if (!updated[0]) throw new MessageAuthorityError("sender_snapshot_repair_conflict", 409, "Agent block changed during repair");
        const item = { messageId: repair.messageId, entityVersion: nextVersion, recordDigest: prepared.recordDigest, senderSnapshotDigest: prepared.senderSnapshotDigest };
        repaired.push(item);
        await normalizeMessageCreateEvent(transaction, { spaceId, channelId, messageId: repair.messageId });
        await transaction.query({ name: "message_sender_repair_ledger_v1",
          text: `INSERT INTO data.message_mutations (space_id, channel_id, message_id, entity_version, mutation_kind, mutation_json, actor_kind, actor_id, occurred_at)
            VALUES ($1,$2,$3,$4,'edit',$5::jsonb,$6,$7,$8)`,
          values: [spaceId, channelId, repair.messageId, nextVersion, JSON.stringify({ senderSnapshotRepair: true, ...item }), principal.kind, principal.id, repairedAt], maxRows: 0 });
        await writeOutbox(transaction, { name: "message_sender_repair_outbox_v1", outboxId: `message:${spaceId}:${repair.messageId}:${nextVersion}`,
          spaceId, topic: "message", aggregateKind: "message", aggregateId: repair.messageId, aggregateSequence: nextVersion, payload: item, at: repairedAt });
      }
      await bumpChannelContentRevision(transaction, { name: "message_sender_repair_content_revision_v2", spaceId, channelId, delta: repairs.length, now: repairedAt });
      const result = { channelId, repaired, repairedAt };
      await storeSpaceCommandReplay(transaction, "message_sender_repair_idempotency_write_v1", {
        spaceId, commandId, commandKind: "message-sender-repair", requestDigest, result, commitSequence: null, at: repairedAt, ttlMs: IDEMPOTENCY_TTL_MS });
      return result;
    });
  }

  async acknowledge(input: {
    requestId: string; commandId: string; requestDigest: string; spaceId: string; channelId: string; principal: MessagePrincipal;
    sequence?: number; messageId?: string; responded?: boolean; respondedMessageId?: string;
    freshInkSeenAt?: string; freshInkSeenBlocks?: Record<string, string>;
  }): Promise<Record<string, unknown>> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    const commandId = bounded(input.commandId, "commandId"), requestDigest = digest(input.requestDigest, "requestDigest");
    const principal = { kind: input.principal.kind, id: bounded(input.principal.id, "principal.id") };
    const messageId = input.messageId === undefined ? undefined : bounded(input.messageId, "messageId");
    if (input.sequence !== undefined && (!Number.isSafeInteger(input.sequence) || input.sequence < 0)) {
      throw new MessageAuthorityError("invalid_command", 400, "sequence is invalid");
    }
    const freshInkInput = validateFreshInkAckInput(input);
    const { shardId, placementEpoch } = await this.placement(requestId, "message.acknowledge", spaceId);
    return writeWithCommitCheck(this.database, { requestId, operation: "message.acknowledge", placement: { spaceId, shardId, placementEpoch } },
      async (transaction, confirmWith) => {
        await messageChannelCapability(transaction, { spaceId, channelId, principal }, "message_viewer_state_update");
        await transaction.query({ name: "message_ack_idempotency_lock_v1",
          text: `SELECT pg_advisory_xact_lock(hashtextextended('message-ack:' || $1::text || ':' || $2::text, 0))`,
          values: [spaceId, commandId], maxRows: 1 });
        const replay = await mutationReplay(transaction, { spaceId, commandId, commandKind: "message-acknowledge", requestDigest }, "message_ack_idempotency_read_v1");
        if (replay) {
          confirmWith({ name: "message_ack_idempotency_replay_confirm_v1",
            text: `SELECT TRUE AS confirmed FROM data.idempotency_keys WHERE space_id = $1 AND idempotency_key = $2
              AND command_kind = 'message-acknowledge' AND request_digest = $3 AND expires_at > statement_timestamp() LIMIT 1`,
            values: [spaceId, commandId, requestDigest], maxRows: 1 });
          const attention = principal.kind !== "user" ? undefined : await remainingAttention(transaction, spaceId, channelId, `user:${principal.id}`, Number(replay.ackedSequence) || 0);
          return { ...replay, ...(attention ? { attention } : {}) };
        }
        const [head] = await transaction.query<QueryResultRow & { sequence: string | number }>({ name: "message_ack_head_v1",
          text: `SELECT COALESCE(MAX(timeline_sequence), 0) AS sequence FROM data.messages WHERE space_id = $1 AND channel_id = $2`,
          values: [spaceId, channelId], maxRows: 1 });
        const committedSequence = Number(head?.sequence ?? 0);
        const target = messageId !== undefined ? (await transaction.query<QueryResultRow & { sequence: string | number }>({
          name: "message_ack_target_v1",
          text: `SELECT timeline_sequence AS sequence FROM data.messages WHERE space_id = $1 AND channel_id = $2 AND message_id = $3 LIMIT 1`,
          values: [spaceId, channelId, messageId], maxRows: 1 }))[0] : undefined;
        const seqPlan = planAcknowledgeSequence(input.sequence !== undefined, input.sequence ?? 0, messageId !== undefined,
          Boolean(target), Number(target?.sequence ?? 0), freshInkInput.hasUpdate, committedSequence);
        assertMsgCheck(seqPlan);
        const subjectId = `${principal.kind}:${principal.id}`, now = new Date().toISOString();
        const { ackedSequence, advanced, version, nextReadAt, freshInkUpdated, freshInkReadState: mergedFreshInkState } =
          await upsertDeliveryCursorWithFreshInk(transaction, { spaceId, subjectId, channelId, sequence: seqPlan.sequence, now, freshInkInput, formatIso: iso });
        const responded = input.responded === true && (await transaction.query({ name: "message_ack_attention_respond_v2",
          text: `UPDATE data.message_attention SET awaiting_response=FALSE
            WHERE space_id=$1 AND subject_id=$2 AND channel_id=$3 AND awaiting_response
              AND CASE WHEN $5::text IS NULL THEN timeline_sequence<=$4 ELSE message_id=$5 END RETURNING message_id`,
          values: [spaceId, subjectId, channelId, ackedSequence,
            input.respondedMessageId === undefined ? null : bounded(input.respondedMessageId, "respondedMessageId")], maxRows: 10_000 })).length > 0;
        if (advanced || responded) {
          await transaction.query({ name: "message_ack_attention_revision_v1",
            text: `INSERT INTO data.message_attention_revisions (space_id, subject_id, channel_id, revision, updated_at) VALUES ($1,$2,$3,1,$4)
              ON CONFLICT (space_id, subject_id, channel_id) DO UPDATE SET
                revision = data.message_attention_revisions.revision + 1, updated_at = EXCLUDED.updated_at`,
            values: [spaceId, subjectId, channelId, now], maxRows: 0 });
        }
        const result = { subjectId, channelId, ackedSequence, advanced, committedSequence, version, updatedAt: nextReadAt,
          freshInkUpdated, freshInkReadState: mergedFreshInkState, ...(responded ? { responded } : {}) };
        const [written] = await transaction.query<{ written_version: string }>({ name: "message_ack_idempotency_write_v2",
          text: `INSERT INTO data.idempotency_keys (space_id, idempotency_key, command_kind, request_digest, result_json, commit_sequence, created_at, expires_at)
            VALUES ($1,$2,'message-acknowledge',$3,$4::jsonb,NULL,$5,$6) RETURNING xmin::text AS written_version`,
          values: [spaceId, commandId, requestDigest, JSON.stringify(result), now, new Date(Date.parse(now) + IDEMPOTENCY_TTL_MS).toISOString()], maxRows: 1 });
        if (typeof written?.written_version === "string" && written.written_version.length > 0) {
          confirmWith({ name: "message_ack_idempotency_confirm_v1",
            text: `SELECT TRUE AS confirmed FROM data.idempotency_keys WHERE space_id = $1 AND idempotency_key = $2
              AND command_kind = 'message-acknowledge' AND request_digest = $3 AND xmin::text = $4 AND expires_at > statement_timestamp() LIMIT 1`,
            values: [spaceId, commandId, requestDigest, written.written_version], maxRows: 1 });
        }
        const attention = principal.kind !== "user" ? undefined : await remainingAttention(transaction, spaceId, channelId, subjectId, ackedSequence);
        return { ...result, ...(attention ? { attention } : {}) };
      });
  }

  async listAnnotations(input: { requestId: string; spaceId: string; channelId: string; principal: MessagePrincipal;
    namespace?: string; annotationId?: string; messageId?: string; afterCreatedAt?: string }): Promise<{ annotations: Record<string, unknown>[]; cursor: null }> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    const namespace = input.namespace ? bounded(input.namespace, "namespace", 160) : null;
    const messageId = input.messageId ? bounded(input.messageId, "messageId") : null;
    const afterCreatedAt = input.afterCreatedAt ? timestamp(input.afterCreatedAt, "afterCreatedAt") : null;
    const annotationId = input.annotationId ? bounded(input.annotationId, "annotationId") : null;
    const rows = await this.inSpaceSingleRead(requestId, "message.annotations", spaceId, (transaction) =>
      transaction.query<QueryResultRow & {
        channel_authorized: boolean; annotation_id: string | null; namespace: string | null; message_id: string | null;
        payload_json: Record<string, unknown> | null; author_user_id: string | null; author_label: string | null;
        version: string | number | null; created_at: Date | string | null; updated_at: Date | string | null;
      }>({
        name: "message_annotations_list_v4",
        text: `WITH annotations_input AS (
            SELECT $1::text AS space_id, $2::text AS channel_id, $3::text AS principal_kind, $4::text AS principal_id
          ), ${channelCapabilityCte({ capability: "message_content_read", inputCte: "annotations_input" })},
          annotation_rows AS (
            SELECT annotation_id, namespace, message_id, payload_json, author_user_id, author_label, version, created_at, updated_at
            FROM data.message_annotations
            WHERE EXISTS (SELECT 1 FROM authorized_channel) AND space_id = $1 AND channel_id = $2 AND target_kind <> 'channel'
              AND ($5::text IS NULL OR namespace = $5) AND ($6::text IS NULL OR message_id = $6)
              AND ($7::timestamptz IS NULL OR created_at > $7) AND ($8::text IS NULL OR annotation_id = $8)
            ORDER BY created_at, annotation_id LIMIT 200
          )
          SELECT COALESCE(granted.authorized, FALSE) AS channel_authorized,
            a.annotation_id, a.namespace, a.message_id, a.payload_json, a.author_user_id, a.author_label, a.version, a.created_at, a.updated_at
          FROM (SELECT 1) one LEFT JOIN authorized_channel granted ON TRUE LEFT JOIN annotation_rows a ON TRUE
          ORDER BY a.created_at, a.annotation_id`,
        values: [spaceId, channelId, principal.kind, principal.id, namespace, messageId, afterCreatedAt, annotationId], maxRows: 201 }));
    requireAuthorizedChannel(rows[0]?.channel_authorized, messageCapabilityError);
    return {
      annotations: rows.flatMap((r) => r.annotation_id === null ? [] : [{
        id: r.annotation_id, namespace: r.namespace!, target: { kind: "message", messageId: r.message_id },
        authorUserId: r.author_user_id!, authorLabel: r.author_label!, payload: r.payload_json!,
        version: Number(r.version), createdAt: iso(r.created_at!), updatedAt: iso(r.updated_at!),
      }]),
      cursor: null,
    };
  }

  async inlineChannelMediaSizesInTx(transaction: DatabaseTransaction, input: { spaceId: string; channelId: string; contentHashes: readonly string[] }): Promise<ReadonlyMap<string, number>> {
    const hashes = filterValidSha256Hashes([...input.contentHashes], 100);
    if (hashes.length === 0) return new Map();
    const rows = await transaction.query<QueryResultRow & { checksum: string; storage_key: string; byte_length: string | number }>({
      name: "message_inline_channel_media_sizes_v1",
      text: `SELECT o.checksum, o.storage_key, o.byte_length FROM data.content_refs r
        JOIN data.content_objects o ON o.space_id = r.space_id AND o.object_id = r.child_object_id
        WHERE r.space_id = $1 AND r.owner_kind = $2 AND r.owner_id = $3 AND r.generation = 0
          AND r.child_object_id = ANY($4::text[]) AND r.ref_id = ANY($5::text[])`,
      values: [input.spaceId, CHANNEL_MEDIA_OWNER_KIND, input.channelId, hashes.map((h) => `sha256:${h}`), hashes.map((h) => channelMediaRefId(input.channelId, h))],
      maxRows: hashes.length });
    const entries = JSON.parse(projectInlineMediaSizesJson(JSON.stringify(rows))) as Array<{ hash: string; bytes: number }>;
    return new Map(entries.map((e) => [e.hash, e.bytes]));
  }

  async inlineChannelMediaSizes(input: { requestId: string; spaceId: string; channelId: string; contentHashes: readonly string[]; placement?: PostgresMessagePlacement }): Promise<ReadonlyMap<string, number>> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    const hashes = filterValidSha256Hashes([...input.contentHashes], 100);
    if (hashes.length === 0) return new Map();
    const { shardId, placementEpoch } = await this.placement(requestId, "message.inline-channel-media-sizes", spaceId, input.placement);
    return this.database.transaction({ requestId, operation: "message.inline-channel-media-sizes", statement: "single_read",
      placement: { spaceId, shardId, placementEpoch } }, (tx) => this.inlineChannelMediaSizesInTx(tx, { spaceId, channelId, contentHashes: hashes }));
  }

  async attachmentAuthority(input: { requestId: string; spaceId: string; channelId: string; messageId: string;
    attachmentId: string; principal: MessagePrincipal; placement?: PostgresMessagePlacement }): Promise<Record<string, unknown>> {
    const { requestId, spaceId, channelId, principal, messageId } = messageIdentity(input);
    const attachmentId = bounded(input.attachmentId, "attachmentId");
    const { shardId, placementEpoch } = await this.placement(requestId, "message.attachment-authority", spaceId, input.placement);
    const inlineMedia = attachmentId.startsWith("cm-") ? parseChannelMedia(`${CHANNEL_MEDIA_SCHEME}${attachmentId.slice(3)}`) : null;
    if (inlineMedia) {
      const [row] = await this.database.transaction({ requestId, operation: "message.attachment-authority", statement: "single_read",
        placement: { spaceId, shardId, placementEpoch } }, (tx) => tx.query<QueryResultRow & {
          channel_authorized: boolean; channel_metadata_json: Record<string, unknown> | null;
          source_channel_id: string | null; source_mode: string | null; object_key: string | null; content_hash: string | null; encoded_bytes: string | number | null;
        }>({
          name: "message_inline_channel_media_authority_v1",
          text: `WITH authority_input AS (
              SELECT $1::text AS space_id, $2::text AS channel_id, $6::text AS principal_kind, $7::text AS principal_id
            ), ${channelCapabilityCte({ capability: "message_content_read", inputCte: "authority_input" })},
            media_row AS (
              SELECT m.channel_id AS source_channel_id, c.mode AS source_mode,
                o.storage_key AS object_key, o.checksum AS content_hash, o.byte_length AS encoded_bytes
              FROM data.messages m JOIN data.channels c ON c.space_id = m.space_id AND c.channel_id = m.channel_id
              JOIN data.content_refs r ON r.space_id = m.space_id AND r.owner_kind = $4 AND r.owner_id = m.channel_id
                AND r.child_object_id = $5 AND r.ref_id = 'channel-media:' || m.channel_id || ':' || $8 AND r.generation = 0
              JOIN data.content_objects o ON o.space_id = r.space_id AND o.object_id = r.child_object_id
              WHERE EXISTS (SELECT 1 FROM authorized_channel) AND m.space_id = $1 AND m.message_id = $3
                AND m.deleted_at IS NULL AND m.recalled_at IS NULL LIMIT 1
            )
            SELECT COALESCE(granted.authorized, FALSE) AS channel_authorized, granted.metadata_json AS channel_metadata_json,
              med.source_channel_id, med.source_mode, med.object_key, med.content_hash, med.encoded_bytes
            FROM (SELECT 1) one LEFT JOIN authorized_channel granted ON TRUE LEFT JOIN media_row med ON TRUE`,
          values: [spaceId, channelId, messageId, CHANNEL_MEDIA_OWNER_KIND, `sha256:${inlineMedia.contentHash}`, principal.kind, principal.id, inlineMedia.contentHash], maxRows: 1 }));
      requireAuthorizedChannel(row?.channel_authorized, messageCapabilityError);
      const check = validateAttachmentAuthorityRow(row?.source_channel_id ?? undefined, row?.source_mode ?? undefined,
        row?.object_key ?? undefined, row?.content_hash ?? undefined, row?.encoded_bytes !== null && row?.encoded_bytes !== undefined,
        Number(row?.encoded_bytes ?? 0), true, inlineMedia.contentHash, true, true, 1, channelId, messageId,
        JSON.stringify(row?.channel_metadata_json ?? {}));
      assertMsgCheck(check);
      return {
        channelId, messageId,
        visibilityScopeId: channelVisibilityScope({ mode: row!.source_mode!, channelId: row!.source_channel_id!, spaceId }),
        attachment: { id: attachmentId, name: inlineMedia.file, mimeType: inlineMedia.mimeType, size: check.encoded_bytes, version: 1 },
        object: { objectKey: row!.object_key!, contentHash: inlineMedia.contentHash, encodedBytes: check.encoded_bytes, checksum: inlineMedia.contentHash },
      };
    }
    const [row] = await this.database.transaction({ requestId, operation: "message.attachment-authority", statement: "single_read",
      placement: { spaceId, shardId, placementEpoch } }, (tx) => tx.query<QueryResultRow & {
        channel_authorized: boolean; channel_metadata_json: Record<string, unknown> | null;
        source_channel_id: string | null; source_mode: string | null; object_key: string | null; content_hash: string | null;
        encoded_bytes: string | number | null; mime_type: string | null; name: string | null;
        presentation_residual_json: Record<string, unknown> | null; version: string | number | null;
      }>({
        name: "message_attachment_authority_v2",
        text: `WITH authority_input AS (
            SELECT $1::text AS space_id, $2::text AS channel_id, $5::text AS principal_kind, $6::text AS principal_id
          ), ${channelCapabilityCte({ capability: "message_content_read", inputCte: "authority_input" })},
          attachment_row AS (
            SELECT a.channel_id AS source_channel_id, c.mode AS source_mode, a.object_key, a.content_hash, a.encoded_bytes,
              a.mime_type, a.name, a.presentation_residual_json, a.version
            FROM data.message_attachment_refs a
            JOIN data.messages m ON m.space_id = a.space_id AND m.message_id = a.message_id
            JOIN data.channels c ON c.space_id = a.space_id AND c.channel_id = a.channel_id
            WHERE EXISTS (SELECT 1 FROM authorized_channel) AND a.space_id = $1 AND a.message_id = $3 AND a.attachment_id = $4
              AND m.deleted_at IS NULL AND m.recalled_at IS NULL LIMIT 1
          )
          SELECT COALESCE(granted.authorized, FALSE) AS channel_authorized, granted.metadata_json AS channel_metadata_json,
            att.source_channel_id, att.source_mode, att.object_key, att.content_hash, att.encoded_bytes,
            att.mime_type, att.name, att.presentation_residual_json, att.version
          FROM (SELECT 1) one LEFT JOIN authorized_channel granted ON TRUE LEFT JOIN attachment_row att ON TRUE`,
        values: [spaceId, channelId, messageId, attachmentId, principal.kind, principal.id], maxRows: 1 }));
    requireAuthorizedChannel(row?.channel_authorized, messageCapabilityError);
    const check = validateAttachmentAuthorityRow(row?.source_channel_id ?? undefined, row?.source_mode ?? undefined,
      row?.object_key ?? undefined, row?.content_hash ?? undefined, row?.encoded_bytes !== null && row?.encoded_bytes !== undefined,
      Number(row?.encoded_bytes ?? 0), false, "", Boolean(row?.mime_type && row?.name),
      row?.version !== null && row?.version !== undefined, Number(row?.version ?? 0), channelId, messageId,
      JSON.stringify(row?.channel_metadata_json ?? {}));
    assertMsgCheck(check);
    return {
      channelId, messageId,
      visibilityScopeId: channelVisibilityScope({ mode: row!.source_mode!, channelId: row!.source_channel_id!, spaceId }),
      attachment: { id: attachmentId, name: row!.name!, mimeType: row!.mime_type!, size: check.encoded_bytes, version: check.version, ...row!.presentation_residual_json },
      object: { objectKey: row!.object_key!, contentHash: row!.content_hash!, encodedBytes: check.encoded_bytes, checksum: row!.content_hash! },
    };
  }

  async liveDeliveryRouting(input: { requestId: string; spaceId: string; channelId: string; messageId: string }): Promise<MessageLiveRouting> {
    const { requestId, spaceId, channelId } = channelRequest(input), messageId = bounded(input.messageId, "messageId");
    return this.inSpaceSingleReadStatements(requestId, "message.live-routing", spaceId, async (transaction) => {
      const [msg] = await transaction.query<QueryResultRow & { author_kind: string; author_id: string; metadata_json: Record<string, unknown> | null }>({
        name: "message_live_routing_source_v1",
        text: `SELECT m.author_kind, m.author_id, c.metadata_json FROM data.messages m
          JOIN data.channels c ON c.space_id = m.space_id AND c.channel_id = m.channel_id
          WHERE m.space_id = $1 AND m.channel_id = $2 AND m.message_id = $3 AND m.deleted_at IS NULL LIMIT 1`,
        values: [spaceId, channelId, messageId], maxRows: 1 });
      if (!msg) throw new MessageAuthorityError("message_not_found", 404, "Block not found");
      const attention = await transaction.query<QueryResultRow & { subject_id: string; kind: string }>({
        name: "message_live_routing_attention_v1",
        text: `SELECT subject_id, kind FROM data.message_attention WHERE space_id = $1
          AND channel_id = $2 AND message_id = $3 AND subject_id LIKE 'user:%' ORDER BY subject_id LIMIT 10000`,
        values: [spaceId, channelId, messageId], maxRows: 10_000 });
      return messageLiveRouting(transaction, spaceId, channelId, attention, msg.author_kind === "user" ? msg.author_id : undefined);
    });
  }

  async liveRecipientUserIds(input: { requestId: string; spaceId: string; channelId: string }): Promise<string[]> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    const { shardId, placementEpoch } = await this.placement(requestId, "message.live-recipients", spaceId);
    return this.database.transaction({ requestId, operation: "message.live-recipients", statement: "single_read",
      placement: { spaceId, shardId, placementEpoch } }, (tx) => liveRecipientUserIds(tx, spaceId, channelId));
  }

  async liveAgentPresence(input: { requestId: string; spaceId: string; channelId: string; instanceIds?: readonly string[] }):
    Promise<{ recipientUserIds: string[]; memberPresence: Record<string, ChannelMemberPresence>; instanceRecords: AgentInstanceRecord[] }> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    return this.inSpaceSingleReadStatements(requestId, "message.live-agent-presence", spaceId, async (tx) => {
      const recipientUserIds = await liveRecipientUserIds(tx, spaceId, channelId);
      const instances = await readChannelInstances(tx, spaceId, [channelId], input.instanceIds);
      return { recipientUserIds, memberPresence: instances.memberPresence.get(channelId) ?? {}, instanceRecords: instances.records.get(channelId) ?? [] };
    });
  }

  async liveAudience(input: { requestId: string; spaceId: string; channelId: string }): Promise<ChannelLiveAudience> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    return this.inSpaceSingleRead(requestId, "message.live-audience", spaceId, (tx) => liveChannelAudience(tx, spaceId, channelId));
  }

  /** Resolve the linked Channels first. A Page's Space need not own every source Channel. */
  async pageEditTargets(requestId: string, channelIds: readonly string[]) {
    const routes = await new PostgresChannelSpaceDirectory(this.database).resolveMany(
      { requestId, operation: "channel.resolve-space.page-edit" }, channelIds);
    const groups = new Map<string, string[]>();
    for (const { spaceId, channelId } of routes.values()) {
      const ids = groups.get(spaceId) ?? [];
      ids.push(channelId);
      groups.set(spaceId, ids);
    }
    const targets = new Map<string, ChannelLiveAudience & { instanceRecords: AgentInstanceRecord[] }>();
    await Promise.all([...groups].map(([spaceId, ids]) =>
      this.inSpaceSingleReadStatements(requestId, "message.page-edit-targets", spaceId, async (tx) => {
        // A combined window can exceed the live Instance bound even if each Channel fits.
        const windows = await loadChannelInstanceRecords(tx, spaceId, ids).catch((error) => {
          if (ids.length > 1 && error instanceof ActiveInstanceLimitError) return undefined;
          throw error;
        });
        for (const id of ids) {
          const records = windows ?? await loadChannelInstanceRecords(tx, spaceId, [id]).catch(() => undefined);
          const instanceRecords = records?.get(id);
          if (!instanceRecords) continue;
          const audience = await liveChannelAudience(tx, spaceId, id).catch(() => undefined);
          // Resting wakes still need reader evidence when live owners are unavailable.
          const recipientUserIds = audience?.recipientUserIds ?? await liveRecipientUserIds(tx, spaceId, id).catch(() => undefined);
          if (recipientUserIds) targets.set(id, { recipientUserIds, instanceRecords, instanceOwnerUserIds: audience?.instanceOwnerUserIds ?? [] });
        }
      }).catch(() => undefined)));
    return targets;
  }

  async searchCandidates(input: MessageSearchCandidatesInput): Promise<MessageSearchCandidate[]> {
    assertMsgCheck(validateSearchCandidatesInput(input.principal.kind, input.limit, MAX_SEARCH_CANDIDATE_PAGE, input.authorKind !== undefined, input.authorKind ?? ""));
    const spaceId = bounded(input.spaceId, "spaceId"), principalId = bounded(input.principal.id, "principal.id");
    const beforeRank = input.beforeRank === undefined ? null : bounded(input.beforeRank, "beforeRank");
    const channelId = input.channelId === undefined ? null : bounded(input.channelId, "channelId");
    const authorKind = input.authorKind ?? null;
    const authorId = authorKind === "user" ? bounded(input.authorId, "authorId") : null;
    const placement = await this.placement(input.requestId, "message.search", spaceId);
    const readable = channelId === null ? "(m.channel_id IN (SELECT channel_id FROM readable)) IS TRUE" : "m.channel_id IN (SELECT channel_id FROM readable)";
    const rows = await this.database.transaction({ requestId: input.requestId, operation: "message.search", statement: "single_read",
      placement: { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch } }, (tx) => tx.query<QueryResultRow>({
        name: channelId === null ? "message_search_candidates_v5" : "message_search_channel_candidates_v5",
        text: `WITH search_input AS (
            SELECT $1::text AS space_id, $2::text AS principal_kind, $3::text AS principal_id
          ), ${catalogPrincipalContextCte("search_input")},
          readable AS MATERIALIZED (
            SELECT c.channel_id FROM data.channels c CROSS JOIN search_input CROSS JOIN principal_context context
            WHERE c.space_id=search_input.space_id
              AND ($6::text IS NULL OR c.channel_id=$6 OR (c.metadata_json->>'kind'='thread' AND c.metadata_json->>'threadRootChannelId'=$6))
              AND ${catalogReadChannelPredicateFromContext({ channelAlias: "c", principalKindSql: "search_input.principal_kind", principalIdSql: "search_input.principal_id", contextAlias: "context" })}
          )
          SELECT m.message_id,m.channel_id,m.timeline_sequence,m.entity_version,m.search_rank_sequence,
            m.author_kind,m.author_id,m.payload_bundle_base64,m.legacy_body,m.attachments_json,m.sent_at
          FROM data.messages m WHERE m.space_id=$1 AND ${readable} AND m.deleted_at IS NULL AND m.recalled_at IS NULL
            AND ($4::text IS NULL OR m.search_rank_sequence < $4) AND ($7::text IS NULL OR m.author_kind=$7) AND ($8::text IS NULL OR m.author_id=$8)
          ORDER BY m.search_rank_sequence DESC LIMIT $5`,
        values: [spaceId, input.principal.kind, principalId, beforeRank, input.limit, channelId, authorKind, authorId], maxRows: input.limit }));
    return rows.map((r) => ({
      messageId: String(r.message_id), channelId: String(r.channel_id), timelineSequence: Number(r.timeline_sequence),
      entityVersion: Number(r.entity_version), searchRankSequence: String(r.search_rank_sequence),
      authorKind: String(r.author_kind), authorId: String(r.author_id),
      payloadBundleBase64: typeof r.payload_bundle_base64 === "string" ? r.payload_bundle_base64 : null,
      legacyBody: typeof r.legacy_body === "string" ? r.legacy_body : null,
      attachmentNames: attachmentNamesOf(r.attachments_json), sentAt: new Date(r.sent_at as string).toISOString(),
    }));
  }

  async history(input: MessageHistoryInput): Promise<MessageHistoryPage> {
    if (this.ownsRequestSession) return this.historyInSession(input);
    const session = this.database.openSession();
    try { return await new PostgresMessageRepository(session, true).historyInSession(input); }
    finally { await session.close(); }
  }

  private async historyInSession(input: MessageHistoryInput): Promise<MessageHistoryPage> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    const beforeTime = input.before === undefined ? null : new Date(input.before);
    const beforePosition = input.beforePosition ?? null, afterPosition = input.afterPosition ?? null;
    const positionsValid = (beforePosition === null || isValidMessagePosition(beforePosition)) && (afterPosition === null || isValidMessagePosition(afterPosition));
    const plan = planMessageHistoryQuery(
      input.order ?? "sequence", input.limit ?? 50, MAX_HISTORY_PAGE,
      input.before !== undefined, beforeTime ? Number.isFinite(beforeTime.getTime()) : true,
      input.beforeSequence !== undefined, input.afterSequence !== undefined,
      input.beforePosition !== undefined, input.afterPosition !== undefined,
      input.beforeMessageId !== undefined, input.afterMessageId !== undefined,
      input.messageId !== undefined, input.documentEndpoints !== undefined,
      input.authorKind !== undefined, input.authorKind ?? "",
      input.expandFoldedTo !== undefined, input.expandFoldedTo ?? 0, positionsValid,
    );
    assertMsgCheck(plan);
    const before = input.beforeSequence === undefined ? null : positive(input.beforeSequence, "beforeSequence");
    const after = input.afterSequence === undefined ? null : nonnegative(input.afterSequence, "afterSequence");
    const beforeMessageId = input.beforeMessageId === undefined ? null : bounded(input.beforeMessageId, "beforeMessageId");
    const afterMessageId = input.afterMessageId === undefined ? null : bounded(input.afterMessageId, "afterMessageId");
    const placement = input.resolvedPlacement ? activeMessagePlacement(spaceId, input.resolvedPlacement) : await this.placement(requestId, "message.history", spaceId);
    const read = <T>(cb: (tx: DatabaseTransaction) => Promise<T>) => this.database.transaction({
      requestId, operation: "message.history", statement: "single_read",
      placement: { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch } }, cb);
    const { limit, forward, direction, expand_fold_cap: expandFoldCap, use_single_query_fold_expand: useSingleQueryFoldExpand, cursor_kind: cursorKind, query_name: queryName } = plan;
    const effPos = `(COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C")`;
    const baseValues: unknown[] = [spaceId, channelId, principal.kind, principal.id, limit, limit + 1, `${principal.kind}:${principal.id}`];
    const extraPredicates: string[] = [], extraValues: unknown[] = [];
    const pushParam = (value: unknown) => { extraValues.push(value); return `$${baseValues.length + extraValues.length}`; };
    if (cursorKind === "doc_endpoints") {
      const first = pushParam(bounded(input.documentEndpoints![0], "documentAnchor")), last = pushParam(bounded(input.documentEndpoints![1], "documentFocus"));
      extraPredicates.push(`AND (${effPos}, message_id COLLATE "C") <= (SELECT ${effPos}, message_id COLLATE "C" FROM data.messages WHERE space_id = $1 AND channel_id = $2 AND deleted_at IS NULL AND message_id IN (${first}::text, ${last}::text) ORDER BY ${effPos} DESC, message_id COLLATE "C" DESC LIMIT 1)`);
    } else if (cursorKind === "pos_before_pair") {
      extraPredicates.push(`AND (${effPos}, message_id COLLATE "C") < (${pushParam(beforePosition)}::text COLLATE "C", ${pushParam(beforeMessageId)}::text COLLATE "C")`);
    } else if (cursorKind === "pos_before_pos") {
      extraPredicates.push(`AND ${effPos} < (${pushParam(beforePosition)}::text COLLATE "C")`);
    } else if (cursorKind === "pos_after_pair") {
      extraPredicates.push(`AND (${effPos}, message_id COLLATE "C") > (${pushParam(afterPosition)}::text COLLATE "C", ${pushParam(afterMessageId)}::text COLLATE "C")`);
    } else if (cursorKind === "pos_after_pos") {
      extraPredicates.push(`AND ${effPos} > (${pushParam(afterPosition)}::text COLLATE "C")`);
    } else if (cursorKind === "seq_before") {
      extraPredicates.push(`AND timeline_sequence < ${pushParam(before)}::bigint`);
    } else if (cursorKind === "seq_after") {
      extraPredicates.push(`AND timeline_sequence > ${pushParam(after)}::bigint`);
    } else if (cursorKind === "seq_before_time") {
      extraPredicates.push(`AND sent_at < ${pushParam(beforeTime!.toISOString())}::timestamptz`);
    }
    if (input.messageId !== undefined) extraPredicates.push(`AND message_id = ${pushParam(bounded(input.messageId, "messageId"))}::text`);
    if (input.authorKind !== undefined) extraPredicates.push(`AND author_kind = ${pushParam(input.authorKind)}::text`);
    const expandFold = useSingleQueryFoldExpand ? { expandLimitParam: pushParam(expandFoldCap), expandExtraLimitParam: pushParam(expandFoldCap - limit) } : undefined;
    const isPos = plan.order === "position";
    const rows = await read((tx) => tx.query<HistoryPageRow>({
      name: queryName,
      text: buildSingleChannelHistoryQuery({
        extraPredicatesSql: extraPredicates.join("\n            "),
        pageOrderSql: isPos ? `${effPos} ${direction}, (message_id COLLATE "C") ${direction}` : `timeline_sequence ${direction}`,
        shownOrderSql: isPos ? `(COALESCE(shown.position, lpad(shown.timeline_sequence::text, 19, '0')) COLLATE "C") ${direction}, (shown.message_id COLLATE "C") ${direction}` : `shown.timeline_sequence ${direction}`,
        outerOrderSql: isPos ? `(COALESCE(page.position, lpad(page.timeline_sequence::text, 19, '0')) COLLATE "C") ${direction}, (page.message_id COLLATE "C") ${direction}` : `page.timeline_sequence ${direction}`,
        ...(expandFold ? { expandFold } : {}),
      }),
      values: [...baseValues, ...extraValues], maxRows: (useSingleQueryFoldExpand ? expandFoldCap : limit) + 1 }));
    const head = rows[0];
    requireAuthorizedChannel(head?.history_authorized, messageCapabilityError);
    const foldExpanded = Boolean(useSingleQueryFoldExpand && head?.fold_expanded), effectiveLimit = foldExpanded ? expandFoldCap : limit;
    const pageRows = rows.filter((row): row is HistoryPageRow & MessageRow => row.message_id !== null);
    const page = pageRows.slice(0, effectiveLimit);
    if (!forward) page.reverse();
    const threadRows: ThreadSummaryRow[] = page.flatMap((r) => r.thread_channel_id === null ? [] : [{
      root_message_id: r.message_id, thread_channel_id: r.thread_channel_id, thread_updated_at: r.thread_updated_at ?? "",
      reply_count: r.reply_count ?? 0, reply_rows: r.reply_rows ?? [] }]);
    await read((tx) => hydrateHistoryAttachmentVersions(tx, spaceId, channelId, page));
    await read((tx) => hydrateTombstoneSenders(tx, spaceId, [...page, ...threadRows.flatMap((r) => r.reply_rows)]));
    const threadSummaries = new Map(threadRows.map((r) => [r.root_message_id, serializeThreadSummary(r)]));
    const principalFreshInkReadState = serializeFreshInkCursorRow(head);
    return {
      messages: page.map((r) => { const m = serializeMessage(r), ts = threadSummaries.get(r.message_id); return ts ? { ...m, threadSummary: ts } : m; }),
      hasMore: pageRows.length > effectiveLimit, ...(foldExpanded ? { foldExpanded: true } : {}),
      principalAckedSequence: Number(head?.acknowledged_sequence ?? 0),
      ...(principalFreshInkReadState ? { principalFreshInkReadState } : {}),
      contentRevision: Number(head?.content_revision ?? 0), historyHeadSequence: Number(head?.history_head_sequence ?? 0),
    };
  }

  async outlineCandidates(input: MessageOutlineCandidatesInput): Promise<MessageOutlineCandidate[]> {
    if (this.ownsRequestSession) return this.outlineCandidatesInSession(input);
    const session = this.database.openSession();
    try { return await new PostgresMessageRepository(session, true).outlineCandidatesInSession(input); }
    finally { await session.close(); }
  }

  private async outlineCandidatesInSession(input: MessageOutlineCandidatesInput): Promise<MessageOutlineCandidate[]> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    const limit = Math.min(input.limit ?? MAX_OUTLINE_CANDIDATE_SCAN, MAX_OUTLINE_CANDIDATE_SCAN);
    if (!Number.isSafeInteger(limit) || limit < 1) throw new MessageAuthorityError("invalid_request", 400, "Outline limit is invalid");
    const placement = input.resolvedPlacement ? activeMessagePlacement(spaceId, input.resolvedPlacement) : await this.placement(requestId, "message.outline", spaceId);
    const effPos = `(COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C")`;
    const rows = await this.database.transaction({ requestId, operation: "message.outline", statement: "single_read",
      placement: { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch } }, (tx) => tx.query<QueryResultRow>({
        name: "message_outline_candidates_v2",
        text: `WITH outline_input AS (
            SELECT $1::text AS space_id, $2::text AS channel_id, $3::text AS principal_kind, $4::text AS principal_id
          ), ${channelCapabilityCte({ capability: "message_content_read", inputCte: "outline_input" })},
          outline_meta AS MATERIALIZED (
            SELECT COALESCE(granted.authorized, FALSE) AS outline_authorized FROM (SELECT 1) one LEFT JOIN authorized_channel granted ON TRUE
          ),
          outline_rows AS MATERIALIZED (
            SELECT message_id, timeline_sequence, position, author_kind, message_kind, payload_bundle_base64, legacy_body
            FROM data.messages WHERE EXISTS (SELECT 1 FROM authorized_channel) AND space_id = $1 AND channel_id = $2
              AND deleted_at IS NULL AND recalled_at IS NULL AND author_kind <> 'system'
              AND message_kind NOT IN ('${CHANNEL_ACTIVITY_MESSAGE_KIND}', '${CHANNEL_QUIET_MESSAGE_KIND}', 'event')
            ORDER BY ${effPos} ASC, (message_id COLLATE "C") ASC LIMIT $5
          )
          SELECT meta.outline_authorized, r.message_id, r.timeline_sequence, r.position, r.author_kind, r.message_kind, r.payload_bundle_base64, r.legacy_body
          FROM outline_meta meta LEFT JOIN outline_rows r ON meta.outline_authorized
          ORDER BY (COALESCE(r.position, lpad(r.timeline_sequence::text, 19, '0')) COLLATE "C") ASC, (r.message_id COLLATE "C") ASC`,
        values: [spaceId, channelId, principal.kind, principal.id, limit], maxRows: limit + 1 }));
    requireAuthorizedChannel(rows[0]?.outline_authorized, messageCapabilityError);
    return rows.flatMap((r) => r.message_id == null ? [] : [{
      messageId: String(r.message_id), timelineSequence: Number(r.timeline_sequence),
      position: typeof r.position === "string" && r.position.length > 0 ? r.position : null,
      authorKind: String(r.author_kind), messageKind: String(r.message_kind),
      payloadBundleBase64: typeof r.payload_bundle_base64 === "string" ? r.payload_bundle_base64 : null,
      legacyBody: typeof r.legacy_body === "string" ? r.legacy_body : null,
    }]);
  }
}
