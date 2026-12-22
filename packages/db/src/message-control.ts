import { enqueueQuestionnaireAnswer, type QuestionnaireAnswerRoute, type QuestionnaireWake } from "./questionnaire-wake.js";
import type { QueryResultRow } from "pg";
import {
  CHANNEL_DOCUMENT_COMMENT_NAMESPACE, CHANNEL_ACTIVITY_MESSAGE_KIND,
  CHANNEL_MEDIA_OWNER_KIND, CHANNEL_MEDIA_SCHEME, CHANNEL_QUIET_MESSAGE_KIND,
  channelMediaRefId, parseChannelMedia, defaultMessagePosition, isValidMessagePosition,
  channelVisibilityScope, isReservedAnnotationNamespace, QUESTIONNAIRE_STATE_ANNOTATION_NAMESPACE,
  questionnaireStateOf, sha256Hex, SYSTEM_ANNOTATION_AUTHOR,
  type ChannelMemberPresence, type QuestionnaireState,
} from "@xmatrix/protocol";
import { readChannelInstances, type AgentInstanceRecord } from "./channel-agent-presence.js";
import { mirrorLegacyDocumentCommentInTx, syncBlockAttachmentsInTx, syncChannelDocumentBlockInTx } from "./document-comment-control.js";
import { serializeFreshInkCursorRow, upsertDeliveryCursorWithFreshInk, validateFreshInkAckInput } from "./fresh-ink-cursor.js";
import { advanceChannelContentRevisionCte } from "./control-command.js";
import type { DatabaseTransaction } from "./contracts.js";
import { storeSpaceCommandReplay } from "./command-replay.js";
import { writeOutbox } from "./outbox.js";
import { catalogPrincipalContextCte, catalogReadChannelPredicateFromContext, requireAuthorizedChannel } from "./channel-capability-policy.js";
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
import { compact, parseBoundedLimit } from "./row-codec.js";
import { editMutationPayload } from "./message-edited-since.js";
import { SYNC_PROFILE_BLOCK_VERSION, type PostgresDocumentPatchBatchInput, type PostgresDocumentPatchBatchResult } from "./message-document-patch.js";
import { prepareEditInvocationTargetsJson } from "./message-invocation-selections.js";
import {
  IDEMPOTENCY_TTL_MS, MAX_HISTORY_PAGE, MAX_OUTLINE_CANDIDATE_SCAN,
  MAX_SEARCH_CANDIDATE_PAGE, MESSAGE_ATTACHMENT_REFS_COLS, MESSAGE_IDEMPOTENCY_COLS,
  MESSAGE_MUTATION_ACCESS, MESSAGE_MUTATIONS_COLS, MESSAGE_OUTBOX_COLS,
  applyMessageEditRowUpdate, applyMessageRestoreRowUpdate, applyMessageTombstoneRowUpdate,
  assertRecallUndoAuthor, attachmentNamesOf, attentionRevisionUpsertSql, bounded,
  channelCapabilityInputCte, channelRequest, digest, editResultReceipt, effPosSql,
  finalizeMutation, isPlainRecord, iso, liveChannelAudience, liveRecipientUserIds,
  messageCapabilityError, messageChannelCapability, messageIdentity, messageLiveRouting,
  messageMutation, messageScope, mutableMessage, mutableMessagesBatch, mutationReplay,
  nonnegative, normalizeMessageCreateEvent, normalizeMessageCreateEventsBatch,
  optionalMutationLiveRouting, parseSealedAttachment, positive, preparedDigests,
  putMessageAnnotation, readObservedHead, recordMessageBlockRevision, remainingAttention,
  requireBlockHomeWriteCapability, serializeMessage, serializeThreadSummary, timestamp,
  tombstoneResultReceipt, writeMessageCollection,
  type ChannelLiveAudience, type HistoryPageRow, type MessageHistoryInput,
  type MessageHistoryPage, type MessageLiveRouting, type MessageOutlineCandidate,
  type MessageOutlineCandidatesInput, type MessagePrincipal, type MessageRow,
  type MessageSearchCandidate, type MessageSearchCandidatesInput, type MutableMessageRow,
  type PostgresMessageCollectionMutation, type PostgresMessageMutationBase,
  type PostgresMessagePlacement, type PostgresSenderSnapshotRepair,
  type PreparedPostgresMessageRecord, type ThreadSummaryRow,
} from "./message-control-shared.js";
import { PostgresMessageMutationRepository } from "./message-control-mutations.js";

export type { PostgresDocumentPatchBatchInput, PostgresDocumentPatchBatchResult, PostgresDocumentPatchOperation } from "./message-document-patch.js";
export { MessageAuthorityError } from "./message-authority-error.js";
export { MESSAGE_MUTATION_ACCESS, expireAppAuthoredMessages, isBillableMessage, normalizeMessageCreateEvent } from "./message-control-shared.js";
export type {
  AppendPostgresMessage, ChannelLiveAudience, MessageEditFamily, MessageHistoryInput,
  MessageHistoryPage, MessageLiveRouting, MessageMutationAccess, MessageMutationFamily,
  MessageOutlineCandidate, MessageOutlineCandidatesInput, MessagePrincipal,
  MessageSearchCandidate, MessageSearchCandidatesInput, PostgresMessageAgentRunIdentity,
  PostgresMessageCollectionMutation, PostgresMessageMutationBase, PostgresMessagePlacement,
  PostgresMessageSenderIdentity, PostgresMessageSequenceReservation, PostgresSenderSnapshotRepair,
  PreparedPostgresMessageAppend, PreparedPostgresMessageRecord,
} from "./message-control-shared.js";

export class PostgresMessageRepository extends PostgresMessageMutationRepository {
  /** Pin the host even when the selected text belongs entirely to embedded Pages. */
  async lockDocumentRevisionInTx(
    transaction: DatabaseTransaction, spaceId: string, channelId: string, expectedRevision: number,
  ): Promise<void> {
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
      throw new MessageAuthorityError("invalid_command", 400, "expectedContentRevision is invalid");
    }
    const [revRow] = await transaction.query<QueryResultRow & { content_revision: string | number }>({
      name: "message_document_patch_revision_lock_v2",
      text: `WITH ch AS MATERIALIZED (
        SELECT channel_id FROM data.channels WHERE space_id = $1 AND channel_id = $2 FOR UPDATE
      ), cc AS MATERIALIZED (
        SELECT content_revision FROM data.channel_content_counters WHERE space_id = $1 AND channel_id = $2 FOR UPDATE
      )
      SELECT (SELECT COUNT(*) FROM ch) AS ch_count, COALESCE((SELECT content_revision FROM cc), 0) AS content_revision`,
      values: [spaceId, channelId], maxRows: 1,
    });
    const currentRevision = Number(revRow?.content_revision ?? 0);
    if (currentRevision !== expectedRevision) {
      throw new MessageAuthorityError(
        "revision_conflict", 409, "Document revision changed since you read it",
        false, "revision_conflict", { currentRevision, expectedRevision },
      );
    }
  }

  async applyDocumentPatchBatchInTx(
    transaction: DatabaseTransaction,
    input: Omit<PostgresDocumentPatchBatchInput, "requestId">,
  ): Promise<PostgresDocumentPatchBatchResult> {
    const { spaceId, channelId, principal } = {
      spaceId: bounded(input.spaceId, "spaceId"), channelId: bounded(input.channelId, "channelId"), principal: input.principal,
    };
    const commandId = bounded(input.commandId, "commandId"), requestDigest = digest(input.requestDigest, "requestDigest");
    if (!Array.isArray(input.operations) || input.operations.length === 0) {
      throw new MessageAuthorityError("invalid_command", 400, "Document patch requires at least one operation");
    }
    const normalizedOps = input.operations.map((op) => ({
      ...op, messageId: bounded(op.messageId, "messageId"),
      expectedEntityVersion: positive(op.expectedEntityVersion, "expectedEntityVersion"),
    }));
    if (new Set(normalizedOps.map((op) => op.messageId)).size !== normalizedOps.length) {
      throw new MessageAuthorityError("invalid_command", 400, "Document patch operations must target distinct messages");
    }
    const lockOrder = normalizedOps.slice().sort((left, right) => left.messageId.localeCompare(right.messageId));
    const replay = await mutationReplay(transaction, { spaceId, commandId, commandKind: "message-document-patch", requestDigest });
    if (replay) {
      const receipt = replay as unknown as PostgresDocumentPatchBatchResult;
      return input.includeLiveRouting ? { ...receipt, reused: true } : receipt;
    }
    if (input.expectedContentRevision !== undefined) {
      await this.lockDocumentRevisionInTx(transaction, spaceId, channelId, input.expectedContentRevision);
    }
    const lockedCandidates = await mutableMessagesBatch(transaction, {
      spaceId, channelId, principal,
      entries: lockOrder.map((op) => ({
        messageId: op.messageId,
        access: op.kind === "edit" ? MESSAGE_MUTATION_ACCESS["edit-message"]
          : op.kind === "restore" ? MESSAGE_MUTATION_ACCESS["block-undo"]
          : op.escalatedAuthorOnly === true ? "author" : MESSAGE_MUTATION_ACCESS["recall-message"],
      })),
    }, true);
    for (const op of lockOrder) {
      const candidate = lockedCandidates.get(op.messageId)!;
      await requireBlockHomeWriteCapability(transaction, spaceId, channelId, candidate, principal);
      if (Number(candidate.entity_version) !== op.expectedEntityVersion) {
        throw new MessageAuthorityError("message_version_conflict", 409, "Message version changed");
      }
      if (op.kind === "edit" && (candidate.recalled_at !== null || candidate.payload_bundle_base64 === null)) {
        throw new MessageAuthorityError("message_not_editable", 409, "Message cannot be edited");
      }
      if (op.kind === "restore") {
        if (candidate.recalled_at === null) {
          throw new MessageAuthorityError("message_not_editable", 409, "Block is not in a cleared state");
        }
        const matched = await querySettledDocumentRecoveryOps(transaction, {
          spaceId, docId: channelId, opIds: [bounded(op.transactionClearProofOpId, "transactionClearProofOpId")],
        });
        if (matched.length === 0) assertRecallUndoAuthor(candidate, principal);
      }
    }

    const batchCommittedAt = new Date().toISOString();
    const opResults: Record<string, unknown>[] = [];
    const batchMutations: {
      messageId: string; entityVersion: number; mutationKind: "edit" | "recall";
      mutationJson: string; outboxId: string; resultJson: string; now: string;
    }[] = [];
    for (const op of normalizedOps) {
      const candidate = lockedCandidates.get(op.messageId)!;
      const expectedVersion = op.expectedEntityVersion;
      const entityVersion = expectedVersion + 1;
      const now = op.kind === "edit" || op.kind === "restore"
        ? timestamp(op.editedAt, "editedAt")
        : op.occurredAt === undefined ? batchCommittedAt : timestamp(op.occurredAt, "occurredAt");
      let result: Record<string, unknown>;
      let mutationPayload: Record<string, unknown>;
      let nextBody: string | null = null;
      let nextPayloadBundleBase64: string | null = null;
      let nextContentHash: string;

      if (op.kind === "edit" || op.kind === "restore") {
        const { bodyHash, recordDigest, senderSnapshotDigest } = preparedDigests(op.prepared);
        const rowInput = {
          spaceId, channelId, messageId: op.messageId, expectedVersion, entityVersion,
          bodyHash, senderSnapshotDigest, recordDigest, now, prepared: op.prepared, nextBody: op.nextBody,
        };
        if (op.kind === "edit") {
          const agentInvocationTargetsJson = await prepareEditInvocationTargetsJson(transaction, {
            spaceId, channelId, principal, entityVersion, bodyHash,
            nextBodyText: typeof op.nextBody === "string" ? op.nextBody : "",
            launch: op.launch, invocationSelections: op.invocationSelections,
          });
          await applyMessageEditRowUpdate(transaction, { ...rowInput, agentInvocationTargetsJson });
        } else {
          await applyMessageRestoreRowUpdate(transaction, rowInput);
        }
        if (op.nextAttachments !== undefined) {
          await syncBlockAttachmentsInTx(transaction, {
            spaceId, channelId, messageId: op.messageId, attachments: op.nextAttachments,
            ownerUserId: principal.kind === "user" ? principal.id : null, now,
          });
        }
        nextBody = op.nextBody ?? null;
        nextPayloadBundleBase64 = op.prepared.payloadBundleBase64;
        nextContentHash = bodyHash;
        mutationPayload = op.kind === "edit"
          ? editMutationPayload(recordDigest, bodyHash, op)
          : { restored: true, recordDigest, bodyHash };
        result = editResultReceipt({
          kind: op.kind, messageId: op.messageId, channelId,
          sequence: Number(candidate.timeline_sequence), entityVersion, now,
          bodyHash, senderSnapshotDigest, recordDigest, attachments: op.nextAttachments,
        });
      } else {
        const redactedContentHash = digest(op.redactedContentHash, "redactedContentHash");
        await applyMessageTombstoneRowUpdate(transaction, {
          spaceId, channelId, messageId: op.messageId, expectedVersion, entityVersion,
          kind: "recall", now, redactedContentHash,
        });
        if (op.clearAttachments === true) {
          await syncBlockAttachmentsInTx(transaction, {
            spaceId, channelId, messageId: op.messageId, attachments: [], ownerUserId: null, now,
          });
        }
        nextContentHash = redactedContentHash;
        mutationPayload = { redacted: true };
        result = tombstoneResultReceipt({
          includeKind: true, kind: "recall", messageId: op.messageId, channelId, spaceId,
          channelMode: candidate.channel_mode, sequence: Number(candidate.timeline_sequence),
          entityVersion, now,
        });
      }
      const mirrorAttachments = op.kind === "recall"
        ? (op.clearAttachments === true ? [] : undefined)
        : op.nextAttachments;
      await syncChannelDocumentBlockInTx(transaction, {
        spaceId, channelId, blockId: op.messageId,
        position: candidate.position ? String(candidate.position) : defaultMessagePosition(Number(candidate.timeline_sequence)),
        legacySequence: Number(candidate.timeline_sequence),
        body: op.kind === "recall" ? "" : (nextBody ?? ""), entityVersion,
        authorKind: candidate.author_kind as "user" | "agent" | "app" | "system",
        authorId: String(candidate.author_id),
        ...(mirrorAttachments !== undefined ? { attachments: mirrorAttachments } : {}),
        archivedAt: op.kind === "recall" ? now : null, now,
      });
      if (op.recordBlockRevision === true) {
        await recordMessageBlockRevision(
          transaction,
          { spaceId, channelId, messageId: op.messageId, expectedVersion, principal },
          candidate,
          {
            entityVersion, kind: op.kind === "restore" ? "restore" : op.kind,
            previousBody: op.previousBody ?? null, nextBody, nextPayloadBundleBase64,
            nextContentHash, sourceExecutionId: op.sourceExecutionId ?? null, now,
          },
        );
      }
      batchMutations.push({
        messageId: op.messageId, entityVersion,
        mutationKind: op.kind === "restore" ? "edit" : op.kind,
        mutationJson: JSON.stringify(mutationPayload),
        outboxId: `message:${spaceId}:${op.messageId}:${entityVersion}`,
        resultJson: JSON.stringify(result), now,
      });
      opResults.push(result);
    }

    const col = <K extends keyof (typeof batchMutations)[number]>(key: K) => batchMutations.map((entry) => entry[key]);
    await normalizeMessageCreateEventsBatch(transaction, { spaceId, channelId, messageIds: col("messageId") });
    const baseReceiptJson = JSON.stringify({ channelId, spaceId, committedAt: batchCommittedAt, operations: opResults });
    const expiresAt = new Date(Date.parse(batchCommittedAt) + IDEMPOTENCY_TTL_MS).toISOString();
    const finalizeRows = await transaction.query<{ content_revision: string | number }>({
      name: "message_document_patch_finalize_v1",
      text: `WITH items AS (
          SELECT message_id, entity_version, mutation_kind, mutation_json, outbox_id, result_json, occurred_at
          FROM unnest($3::text[], $4::int[], $5::text[], $6::jsonb[], $7::text[], $8::jsonb[], $9::timestamptz[])
            AS t(message_id, entity_version, mutation_kind, mutation_json, outbox_id, result_json, occurred_at)
        ), ledger AS (
          INSERT INTO data.message_mutations (${MESSAGE_MUTATIONS_COLS})
          SELECT $1, $2, i.message_id, i.entity_version, i.mutation_kind, i.mutation_json, $10, $11, i.occurred_at FROM items i
        ), outbox AS (
          INSERT INTO data.outbox (${MESSAGE_OUTBOX_COLS})
          SELECT i.outbox_id, $1, 'message', 'message', i.message_id, i.entity_version,
                 i.result_json, 'pending', 0, i.occurred_at, NULL, i.occurred_at, i.occurred_at FROM items i
        ), ${advanceChannelContentRevisionCte("$1", "$2", "$12")}, replay AS (
          INSERT INTO data.idempotency_keys (${MESSAGE_IDEMPOTENCY_COLS})
          SELECT $1, $13, 'message-document-patch', $14,
                 $15::jsonb || jsonb_build_object('contentRevision', rev.content_revision), NULL, $12, $16 FROM rev
        )
        SELECT content_revision FROM rev`,
      values: [
        spaceId, channelId, col("messageId"), col("entityVersion"), col("mutationKind"),
        col("mutationJson"), col("outboxId"), col("resultJson"), col("now"),
        principal.kind, principal.id, batchCommittedAt, commandId, requestDigest, baseReceiptJson, expiresAt,
      ],
      maxRows: 1,
    });
    const contentRevision = parseContentRevision(finalizeRows[0]?.content_revision);
    if (input.settledClearProofOpIds && input.settledClearProofOpIds.length > 0) {
      await settleDocumentRecoveryOpsInTx(transaction, {
        spaceId, docId: channelId, opIds: normalizeDocumentRecoveryOpIds(input.settledClearProofOpIds),
        appliedVersion: contentRevision ?? 1, allowInsert: true,
      });
    }
    const storedReceipt: PostgresDocumentPatchBatchResult = compact({
      channelId, spaceId, committedAt: batchCommittedAt, contentRevision, operations: opResults,
    });
    const liveRouting = await optionalMutationLiveRouting(
      transaction, spaceId, channelId, principal, input.includeLiveRouting,
    );
    return compact({ ...storedReceipt, liveRouting });
  }

  async applyDocumentPatchBatch(input: PostgresDocumentPatchBatchInput): Promise<PostgresDocumentPatchBatchResult> {
    const scope = messageScope(input);
    return this.inSpace(scope.requestId, "message.document-patch", scope.spaceId, (transaction) =>
      this.applyDocumentPatchBatchInTx(transaction, { ...input, spaceId: scope.spaceId, channelId: scope.channelId, principal: scope.principal }),
    );
  }

  /**
   * Read per-block content revision history (`data.block_revisions`) after
   * enforcing read capability on both the viewing Channel and the block's
   * `home_container_id` (design §2.2).
   */
  async listBlockRevisions(input: {
    requestId: string; spaceId: string; channelId: string; blockId: string; principal: MessagePrincipal; limit?: number;
  }): Promise<{
    blockId: string; channelId: string; homeContainerId: string;
    currentVersion: number; recalledAt: string | null; revisions: BlockRevisionRecord[];
  }> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    const blockId = bounded(input.blockId, "blockId");
    const limit = Math.min(Math.max(1, Math.trunc(input.limit ?? 20)), 50);
    return this.inSpaceSingleReadStatements(requestId, "message.block-revisions", spaceId, async (transaction) => {
      const { row, homeContainerId } = await readReadableChannelBlockRow<MutableMessageRow>(transaction, {
        spaceId, channelId, blockId, principal,
      });
      const revisions = await listStoredBlockRevisions(transaction, { spaceId, blockId, limit });
      return {
        blockId, channelId, homeContainerId,
        currentVersion: Number(row.entity_version), recalledAt: iso(row.recalled_at), revisions,
      };
    });
  }

  /**
   * Preflight a one-step block content undo: verifies read access on the
   * viewing Channel, write permission on `home_container_id` (plus author/admin
   * check for `turn` blocks), and returns the immediate prior revision.
   */
  async readBlockUndoTarget(input: {
    requestId: string; spaceId: string; channelId: string; blockId: string; principal: MessagePrincipal; targetRevision?: number;
  }): Promise<{
    candidate: Record<string, unknown>; homeContainerId: string; currentVersion: number;
    currentRevision: BlockRevisionRecord | null; targetRevision: BlockRevisionRecord | null;
  }> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    const blockId = bounded(input.blockId, "blockId");
    return this.inSpace(requestId, "message.block-undo-preflight", spaceId, async (transaction) => {
      const row = await mutableMessage(
        transaction, { spaceId, channelId, messageId: blockId, principal }, false, MESSAGE_MUTATION_ACCESS["block-undo"],
      );
      assertRecallUndoAuthor(row, principal);
      const homeContainerId = await requireBlockHomeWriteCapability(
        transaction, spaceId, channelId, row, principal, "message_active_command_preflight",
      );
      const revisions = await listStoredBlockRevisions(transaction, { spaceId, blockId, limit: input.targetRevision !== undefined ? 50 : 2 });
      return {
        candidate: serializeMessageRow(row, iso), homeContainerId, currentVersion: Number(row.entity_version),
        currentRevision: revisions[0] ?? null,
        targetRevision: input.targetRevision !== undefined
          ? revisions.find((rev) => rev.revision === input.targetRevision) ?? null : revisions[1] ?? null,
      };
    });
  }

  /**
   * Revert one block's content by one step to `targetRevisionNumber` under a
   * row lock, rechecking `home_container_id` write permission and rejecting
   * concurrent edits (`block_undo_conflict`, 409) instead of overwriting them.
   */
  async undoBlockRevision(input: PostgresMessageMutationBase & {
    prepared: PreparedPostgresMessageRecord; restoredAt: string; targetRevisionNumber: number;
    previousBody: string | null; restoredBody: string | null;
  }): Promise<Record<string, unknown>> {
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
        throw new MessageAuthorityError("block_undo_conflict", 409,
          `Block ${messageId} was concurrently modified (current v${candidate.entity_version}, expected v${expectedVersion})`);
      }
      const entityVersion = expectedVersion + 1;
      const { bodyHash, recordDigest, senderSnapshotDigest } = preparedDigests(input.prepared);
      await applyMessageRestoreRowUpdate(transaction, {
        name: "message_block_undo_update_v1", channelOnly: false,
        spaceId, channelId, messageId, expectedVersion, entityVersion,
        bodyHash, senderSnapshotDigest, recordDigest, now, prepared: input.prepared, nextBody: input.restoredBody,
      });
      await recordMessageBlockRevision(transaction, mutation, candidate, {
        entityVersion, kind: "restore", previousBody: input.previousBody, nextBody: input.restoredBody,
        nextPayloadBundleBase64: input.prepared.payloadBundleBase64, nextContentHash: bodyHash,
        basedOnRevision: input.targetRevisionNumber, now,
      });
      const result = editResultReceipt({
        messageId, channelId, homeContainerId, sequence: Number(candidate.timeline_sequence), entityVersion,
        restoredFromRevision: input.targetRevisionNumber, now, bodyHash, senderSnapshotDigest, recordDigest,
      });
      const contentRevision = await finalizeMutation(transaction, {
        spaceId, channelId, messageId, commandId, commandKind: "message-undo", requestDigest, entityVersion,
        mutationKind: "edit", mutation: { restoredFromRevision: input.targetRevisionNumber, recordDigest }, principal, result, now,
      });
      return compact({ ...result, contentRevision });
    });
  }

  async mutateCollection(input: PostgresMessageCollectionMutation): Promise<Record<string, unknown>> {
    const mutation = messageMutation(input);
    const { spaceId, channelId, principal, commandId, messageId, expectedVersion, requestDigest } = mutation;
    const commandKind = input.kind === "document-comment"
      ? ("document-comment-annotation" as const)
      : (`message-${input.kind}` as const);
    const access = input.kind === "document-comment" && input.action === "remove"
      ? MESSAGE_MUTATION_ACCESS["recall-message"] : MESSAGE_MUTATION_ACCESS[commandKind];
    return this.mutateMessage(mutation, commandKind, commandKind, access, async (transaction, candidate) => {
      const now = new Date().toISOString();
      const entityVersion = expectedVersion + 1;
      let column: "reactions_json" | "annotations_json" | "attachments_json";
      let collection: Record<string, unknown>[];
      let result: Record<string, unknown>;
      if (input.kind === "reaction") {
        column = "reactions_json";
        collection = structuredClone(candidate.reactions_json) as Record<string, unknown>[];
        const emoji = bounded(input.emoji, "emoji", 80);
        const reactorLabel = bounded(input.reactorLabel, "reactorLabel");
        // The same identity a message from this principal carries.
        const identityId = principal.kind === "user" ? `user:${principal.id}` : principal.id;
        const group = collection.find((entry) => entry.emoji === emoji);
        const reactors = group && Array.isArray(group.reactors)
          ? group.reactors as Record<string, unknown>[] : [];
        const index = reactors.findIndex((entry) => entry.identityId === identityId);
        const added = index < 0;
        if (added) reactors.push({ identityId, label: reactorLabel });
        else reactors.splice(index, 1);
        if (group) {
          group.reactors = reactors;
          if (reactors.length === 0) collection.splice(collection.indexOf(group), 1);
        } else collection.push({ emoji, reactors });
        if (added) {
          await transaction.query({
            name: "message_reaction_upsert_v2",
            text: `INSERT INTO data.message_reactions
              (space_id, channel_id, message_id, emoji, reactor_kind, reactor_user_id, reactor_label,
               created_at, updated_at) VALUES ($1,$2,$3,$4,$8,$5,$6,$7,$7)
              ON CONFLICT (space_id, message_id, emoji, reactor_user_id) DO UPDATE SET
                reactor_kind = EXCLUDED.reactor_kind,
                reactor_label = EXCLUDED.reactor_label, updated_at = EXCLUDED.updated_at`,
            values: [spaceId, channelId, messageId, emoji, principal.id, reactorLabel, now, principal.kind],
            maxRows: 0,
          });
          // Reacting to a mention answers it.
          await transaction.query({
            name: "message_reaction_attention_respond_v1",
            text: `WITH responded AS (
                UPDATE data.message_attention SET awaiting_response=FALSE
                WHERE space_id=$1 AND subject_id=$2 AND channel_id=$3 AND message_id=$4
                  AND awaiting_response RETURNING 1
              ) ${attentionRevisionUpsertSql("SELECT $1,$2,$3,1,$5 WHERE EXISTS (SELECT 1 FROM responded)")}`,
            values: [spaceId, `${principal.kind}:${principal.id}`, channelId, messageId, now], maxRows: 0,
          });
        } else {
          await transaction.query({
            name: "message_reaction_remove_v2",
            text: `DELETE FROM data.message_reactions WHERE space_id = $1 AND message_id = $2
              AND emoji = $3 AND reactor_user_id = $4 AND COALESCE(reactor_kind, 'user') = $5`,
            values: [spaceId, messageId, emoji, principal.id, principal.kind], maxRows: 0,
          });
        }
        result = { messageId, channelId, reactions: collection };
      } else if (input.kind === "annotation" || input.kind === "document-comment") {
        column = "annotations_json";
        collection = structuredClone(candidate.annotations_json) as Record<string, unknown>[];
        const annotationId = bounded(input.annotationId, "annotationId");
        const index = collection.findIndex((entry) => entry.id === annotationId);
        if (input.kind === "document-comment") {
          if (index >= 0 && String(collection[index]!.namespace ?? "") !== CHANNEL_DOCUMENT_COMMENT_NAMESPACE) {
            throw new MessageAuthorityError("forbidden", 403, "Annotation belongs to another namespace");
          }
          // A range edit may have moved this thread to a different paragraph.
          // Never recreate the old copy or replace newer replies during a retry.
          const version = index < 0 ? 0 : Number(collection[index]!.version);
          if (version !== input.expectedAnnotationVersion) {
            throw new MessageAuthorityError("revision_conflict", 409, "Document comment changed. Refresh and retry.");
          }
          if (input.action === "remove" && (principal.kind !== "user" || version < 1)) {
            throw new MessageAuthorityError("forbidden", 403, "Cannot delete this document comment");
          }

        } else {
          if (principal.kind !== "user") throw new MessageAuthorityError(
            "forbidden", 403, "Annotation actor is invalid",
          );
          // Reserved namespaces hold the Hub's own judgments (annotateAsSystem):
          // no principal writes, replaces or removes one.
          if ((index >= 0 && isReservedAnnotationNamespace(String(collection[index]!.namespace ?? ""))) ||
              (input.action !== "remove" && typeof input.namespace === "string" &&
                isReservedAnnotationNamespace(input.namespace))) {
            throw new MessageAuthorityError("forbidden", 403, "Annotation namespace is reserved");
          }
        }
        if (input.action === "remove") {
          if (index < 0) throw new MessageAuthorityError("annotation_not_found", 404, "Annotation not found");
          collection.splice(index, 1);
          await transaction.query({
            name: "message_annotation_remove_v1",
            text: "DELETE FROM data.message_annotations WHERE space_id = $1 AND annotation_id = $2",
            values: [spaceId, annotationId], maxRows: 0,
          });
          if (input.kind === "document-comment") {
            await transaction.query({
              name: "document_comment_mirror_remove_v1",
              text: "DELETE FROM data.document_comments WHERE space_id=$1 AND channel_id=$2 AND comment_id=$3 AND NOT cross_source",
              values: [spaceId, channelId, annotationId], maxRows: 0,
            });
          }
          result = { annotationId, messageId, channelId, removed: true };
        } else {
          const namespace = input.kind === "document-comment"
            ? CHANNEL_DOCUMENT_COMMENT_NAMESPACE : bounded(input.namespace, "namespace", 160);
          const authorLabel = bounded(input.authorLabel ?? principal.id, "authorLabel");
          result = await putMessageAnnotation(transaction, "message_annotation_upsert_v1", {
            spaceId, channelId, messageId, annotationId, namespace, collection, index,
            authorUserId: principal.id, authorLabel, payload: input.payload ?? {}, now,
          });
          if (input.kind === "document-comment") {
            const payload = input.payload ?? {};
            await mirrorLegacyDocumentCommentInTx(transaction, {
              spaceId, channelId, commentId: annotationId, anchorBlockId: messageId,
              endBlockId: typeof payload.endChunkId === "string" && payload.endChunkId || messageId,
              payload, status: payload.status === "resolved" || payload.status === "resolving" ? payload.status : "open",
              authorUserId: principal.id, authorLabel, version: input.expectedAnnotationVersion + 1, now,
            });
          }
        }
      } else {
        column = "attachments_json";
        collection = structuredClone(candidate.attachments_json) as Record<string, unknown>[];
        if (input.action === "remove") {
          const attachmentId = bounded(input.attachmentId, "attachmentId");
          const index = collection.findIndex((entry) => entry.id === attachmentId);
          if (index < 0) throw new MessageAuthorityError("message_attachment_not_found", 404, "Attachment not found");
          collection.splice(index, 1);
          await transaction.query({
            name: "message_attachment_remove_v1",
            text: `DELETE FROM data.message_attachment_refs WHERE space_id = $1 AND message_id = $2 AND attachment_id = $3`,
            values: [spaceId, messageId, attachmentId], maxRows: 0,
          });
        } else {
          const sealed = input.sealedAttachments;
          if (!Array.isArray(sealed) || sealed.length < 1 || sealed.length > 10) {
            throw new MessageAuthorityError("attachment_authority_invalid", 400, "Verified attachment receipts are required");
          }
          const existing = new Set(collection.map((entry) => String(entry.id)));
          const ownerUserId = input.attachmentOwnerUserId
            ? bounded(input.attachmentOwnerUserId, "attachmentOwnerUserId")
            : principal.kind === "user" ? principal.id : null;
          for (const attachment of sealed) {
            const parsed = parseSealedAttachment(attachment);
            if (existing.has(parsed.attachment_id)) {
              throw new MessageAuthorityError("message_attachment_conflict", 409, "Attachment is already bound");
            }
            existing.add(parsed.attachment_id);
            await transaction.query({
              name: "message_attachment_upsert_v1",
              text: `INSERT INTO data.message_attachment_refs (${MESSAGE_ATTACHMENT_REFS_COLS})
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,1,$12,$12)`,
              values: [spaceId, parsed.attachment_id, messageId, channelId, ownerUserId,
                parsed.object_key, parsed.content_hash, parsed.encoded_bytes, parsed.mime_type,
                parsed.name, parsed.presentation_residual_json ? JSON.stringify(parsed.presentation_residual_json) : null,
                now], maxRows: 0,
            });
            collection.push(attachment);
          }
        }
        result = { messageId, channelId, entityVersion, attachments: collection };
      }
      await writeMessageCollection(transaction, `message_${input.kind}_collection_update_v1`, {
        spaceId, channelId, messageId, column,
        invocationInputVersion: input.kind === "reaction" ? "COALESCE(invocation_input_version,$7)" : "$5",
        collection, entityVersion, expectedVersion, now,
      });
      await finalizeMutation(transaction, {
        spaceId, channelId, messageId, commandId, commandKind, requestDigest, entityVersion,
        mutationKind: input.kind === "document-comment" ? "annotation" : input.kind, mutation: result, principal, result, now,
      });
      return result;
    });
  }

  private async lockLiveMessageForSystem(
    transaction: DatabaseTransaction, name: string, spaceId: string, channelId: string, messageId: string,
  ): Promise<MutableMessageRow | undefined> {
    return (await transaction.query<MutableMessageRow>({
      name,
      text: `SELECT m.* FROM data.messages m WHERE m.space_id = $1 AND m.channel_id = $2
        AND m.message_id = $3 AND m.deleted_at IS NULL AND m.recalled_at IS NULL LIMIT 1 FOR UPDATE`,
      values: [spaceId, channelId, messageId], maxRows: 1,
    }))[0];
  }

  private async commitSystemAnnotation(
    transaction: DatabaseTransaction,
    input: {
      upsertName: string; collectionName: string; spaceId: string; channelId: string; messageId: string;
      annotationId: string; namespace: string; collection: Record<string, unknown>[]; index: number;
      payload: unknown; expectedVersion: number; commandIdPrefix: string; commandKind: string;
      requestDigest: string; now: string;
    },
  ): Promise<Record<string, unknown>> {
    const entityVersion = input.expectedVersion + 1;
    const annotation = await putMessageAnnotation(transaction, input.upsertName, {
      ...input, authorUserId: SYSTEM_ANNOTATION_AUTHOR, authorLabel: "xMatrix",
    });
    // A judgment about a message leaves invocation_input_version alone.
    await writeMessageCollection(transaction, input.collectionName, {
      ...input, column: "annotations_json", invocationInputVersion: null, entityVersion,
    });
    await finalizeMutation(transaction, {
      ...input, entityVersion, commandId: `${input.commandIdPrefix}:${entityVersion}`.slice(0, 200),
      mutationKind: "annotation", mutation: annotation, principal: { kind: "system" as const, id: "xmatrix" }, result: annotation,
    });
    return annotation;
  }

  async settleQuestionnaire(input: {
    requestId: string; spaceId: string; channelId: string; messageId: string; settlement: QuestionnaireState;
    participant?: MessagePrincipal;
    /** Decode the locked block using the Hub's payload codec. */
    answerRoute?: (payload: string | null) => QuestionnaireAnswerRoute | undefined;
    /** A withdrawal names the Instance that asked; only its own card settles. */
    askedByInstanceId?: string; requestDigest: string;
  }): Promise<{ state: QuestionnaireState; changed: boolean; wake?: QuestionnaireWake } | null> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    const messageId = bounded(input.messageId, "messageId");
    const commandKind = "message-questionnaire-settle";
    return this.inSpace(requestId, commandKind, spaceId, async (transaction) => {
      if (input.participant) {
        await messageChannelCapability(transaction, { spaceId, channelId, principal: input.participant }, "message_active_command");
      }
      const candidate = await this.lockLiveMessageForSystem(
        transaction, "message_questionnaire_candidate_v1", spaceId, channelId, messageId,
      );
      if (!candidate) return null;
      if (input.askedByInstanceId !== undefined &&
          (candidate.author_kind !== "agent" || candidate.author_id !== input.askedByInstanceId)) return null;
      const collection = structuredClone(candidate.annotations_json) as Record<string, unknown>[];
      const settled = questionnaireStateOf(collection);
      if (settled) return { state: settled, changed: false };
      const route = input.settlement.state === "answered" && candidate.author_kind === "agent"
        ? input.answerRoute?.(candidate.payload_bundle_base64) : undefined;
      if (input.settlement.state === "answered" && !route) return null;
      const now = new Date().toISOString();
      await this.commitSystemAnnotation(transaction, {
        upsertName: "message_questionnaire_annotation_upsert_v1",
        collectionName: "message_questionnaire_collection_update_v1",
        spaceId, channelId, messageId,
        annotationId: `questionnaire:${messageId}`.slice(0, 200),
        namespace: QUESTIONNAIRE_STATE_ANNOTATION_NAMESPACE,
        collection, index: -1, payload: input.settlement,
        expectedVersion: Number(candidate.entity_version),
        commandIdPrefix: `questionnaire-settle:${messageId}`,
        commandKind, requestDigest: digest(input.requestDigest, "requestDigest"), now,
      });
      // A settled card no longer waits on anyone.
      await transaction.query({
        name: "message_questionnaire_wait_end_v1",
        text: `WITH ended AS (
            UPDATE data.message_attention SET awaiting_response=FALSE
            WHERE space_id=$1 AND channel_id=$2 AND message_id=$3 AND awaiting_response
            RETURNING subject_id
          ) ${attentionRevisionUpsertSql("SELECT DISTINCT $1,subject_id,$2,1,$4::timestamptz FROM ended")}`,
        values: [spaceId, channelId, messageId, now], maxRows: 0,
      });
      const wake = route && await enqueueQuestionnaireAnswer(transaction, {
        requestId, spaceId, channelId, messageId, route, answers: input.settlement.answers ?? {}, now,
      });
      return compact({ state: input.settlement, changed: true, wake: wake || undefined });
    });
  }

  async annotateAsSystem(input: {
    requestId: string; spaceId: string; channelId: string; messageId: string;
    namespace: string; annotationId: string; payload: Record<string, unknown>; requestDigest: string;
  }): Promise<Record<string, unknown> | null> {
    return this.patchSystemAnnotation({ ...input, transform: () => input.payload });
  }

  async patchSystemAnnotation(input: {
    requestId: string; spaceId: string; channelId: string; messageId: string;
    namespace: string; annotationId: string; requestDigest?: string;
    transform: (previousPayload: Record<string, unknown> | undefined) => Record<string, unknown> | null;
  }): Promise<Record<string, unknown> | null> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    const messageId = bounded(input.messageId, "messageId");
    const namespace = bounded(input.namespace, "namespace", 160);
    if (!isReservedAnnotationNamespace(namespace)) throw new MessageAuthorityError(
      "invalid_command", 400, "A system annotation needs a reserved namespace",
    );
    const annotationId = bounded(input.annotationId, "annotationId");
    const explicitDigest = input.requestDigest ? digest(input.requestDigest, "requestDigest") : undefined;
    // Only database facts are recorded here; live publication follows outside
    // this boundary. A fresh attempt rechecks the message and its annotation.
    return this.inSpace(requestId, "message.system-annotation", spaceId, async (transaction) => {
      const candidate = await this.lockLiveMessageForSystem(
        transaction, "message_system_annotation_candidate_v1", spaceId, channelId, messageId,
      );
      if (!candidate) return null;
      const collection = structuredClone(candidate.annotations_json) as Record<string, unknown>[];
      const index = collection.findIndex((entry) => entry.id === annotationId);
      const previous = index >= 0 ? collection[index] : undefined;
      const nextPayload = input.transform(isPlainRecord(previous?.payload) ? previous.payload : undefined);
      if (!nextPayload || (previous && JSON.stringify(previous.payload) === JSON.stringify(nextPayload))) return null;
      return this.commitSystemAnnotation(transaction, {
        upsertName: "message_system_annotation_upsert_v2",
        collectionName: "message_system_annotation_collection_update_v1",
        spaceId, channelId, messageId, annotationId, namespace,
        collection, index, payload: nextPayload,
        expectedVersion: Number(candidate.entity_version),
        commandIdPrefix: `system-annotation:${annotationId}`,
        commandKind: "message-system-annotation",
        requestDigest: explicitDigest ?? await sha256Hex(JSON.stringify([namespace, messageId, nextPayload])),
        now: new Date().toISOString(),
      });
    });
  }

  async repairSenderSnapshots(input: PostgresSenderSnapshotRepair): Promise<Record<string, unknown>> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    const commandId = bounded(input.commandId, "commandId");
    const requestDigest = digest(input.requestDigest, "requestDigest");
    const agentId = bounded(input.agentId, "agentId");
    const repairedAt = timestamp(input.repairedAt, "repairedAt");
    if (principal.kind !== "user" || input.repairs.length < 1 || input.repairs.length > 64) {
      throw new MessageAuthorityError("invalid_command", 400, "Sender repair is invalid");
    }
    const repairs = input.repairs.map((entry) => ({
      ...entry,
      messageId: bounded(entry.messageId, "repairs.messageId"),
      expectedEntityVersion: positive(entry.expectedEntityVersion, "repairs.expectedEntityVersion"),
      expectedRecordDigest: digest(entry.expectedRecordDigest, "repairs.expectedRecordDigest"),
    })).sort((left, right) => left.messageId.localeCompare(right.messageId));
    if (new Set(repairs.map((entry) => entry.messageId)).size !== repairs.length) {
      throw new MessageAuthorityError("invalid_command", 400, "Repair message ids must be unique");
    }
    return this.inSpace(requestId, "message.sender-repair", spaceId, async (transaction) => {
      const replay = await mutationReplay(transaction, {
        spaceId, commandId, commandKind: "message-sender-repair", requestDigest,
      });
      if (replay) return replay;
      await messageChannelCapability(transaction, { spaceId, channelId, principal },
        "message_maintenance_repair");
      const rows = await transaction.query<MutableMessageRow>({
        name: "message_sender_repair_lock_v1",
        text: `SELECT * FROM data.messages WHERE space_id = $1 AND channel_id = $2
          AND message_id = ANY($3::text[]) AND deleted_at IS NULL ORDER BY message_id FOR UPDATE`,
        values: [spaceId, channelId, repairs.map((entry) => entry.messageId)], maxRows: repairs.length,
      });
      const byId = new Map(rows.map((row) => [row.message_id, row]));
      for (const repair of repairs) {
        const row = byId.get(repair.messageId);
        if (!row || row.author_kind !== "agent" || row.author_id !== agentId ||
            Number(row.entity_version) !== repair.expectedEntityVersion ||
            row.record_digest !== repair.expectedRecordDigest || !row.payload_bundle_base64) {
          throw new MessageAuthorityError(
            "sender_snapshot_repair_conflict", 409,
            "Agent sender repair no longer matches canonical message authority",
          );
        }
      }
      const repaired: Record<string, unknown>[] = [];
      for (const repair of repairs) {
        const nextVersion = repair.expectedEntityVersion + 1;
        const prepared = repair.prepared;
        const { bodyHash, senderSnapshotDigest, recordDigest } = preparedDigests(prepared);
        const updated = await transaction.query({
          name: "message_sender_repair_update_v1",
          text: `WITH updated AS (
            UPDATE data.messages SET entity_version = $4, invocation_input_version = $4, updated_at = $5,
            field_presence_base64 = $6, payload_bundle_base64 = $7, body_hash = $8,
            sender_snapshot_digest = $9, record_digest = $10, record_encoded_bytes = $11,
            preview_json = $14::jsonb
            WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
              AND entity_version = $12 AND record_digest = $13
            RETURNING space_id, channel_id, message_id, container_kind, entity_version, updated_at
          ), doc_block AS (${SYNC_PROFILE_BLOCK_VERSION})
          SELECT message_id FROM updated`,
          values: [spaceId, channelId, repair.messageId, nextVersion, repairedAt,
            prepared.fieldPresenceBase64, prepared.payloadBundleBase64,
            bodyHash, senderSnapshotDigest, recordDigest,
            positive(prepared.recordEncodedBytes, "prepared.recordEncodedBytes"),
            repair.expectedEntityVersion, repair.expectedRecordDigest,
            storedMessagePreview(prepared.preview)], maxRows: 1,
        });
        if (!updated[0]) throw new MessageAuthorityError(
          "sender_snapshot_repair_conflict", 409, "Agent sender message changed during repair",
        );
        const item = {
          messageId: repair.messageId, entityVersion: nextVersion,
          recordDigest: prepared.recordDigest, senderSnapshotDigest: prepared.senderSnapshotDigest,
        };
        repaired.push(item);
        await normalizeMessageCreateEvent(transaction, { spaceId, channelId, messageId: repair.messageId });
        await transaction.query({
          name: "message_sender_repair_ledger_v1",
          text: `INSERT INTO data.message_mutations (${MESSAGE_MUTATIONS_COLS}) VALUES ($1,$2,$3,$4,'edit',$5::jsonb,$6,$7,$8)`,
          values: [spaceId, channelId, repair.messageId, nextVersion,
            JSON.stringify({ senderSnapshotRepair: true, ...item }), principal.kind, principal.id, repairedAt], maxRows: 0,
        });
        await writeOutbox(transaction, {
          name: "message_sender_repair_outbox_v1", outboxId: `message:${spaceId}:${repair.messageId}:${nextVersion}`,
          spaceId, topic: "message", aggregateKind: "message", aggregateId: repair.messageId,
          aggregateSequence: nextVersion, payload: item, at: repairedAt,
        });
      }
      await bumpChannelContentRevision(transaction, {
        name: "message_sender_repair_content_revision_v2", spaceId, channelId, delta: repairs.length, now: repairedAt,
      });
      const result = { channelId, repaired, repairedAt };
      await storeSpaceCommandReplay(transaction, "message_sender_repair_idempotency_write_v1", {
        spaceId, commandId, commandKind: "message-sender-repair", requestDigest,
        result, commitSequence: null, at: repairedAt, ttlMs: IDEMPOTENCY_TTL_MS,
      });
      return result;
    });
  }

  async acknowledge(input: {
    requestId: string; commandId: string; requestDigest: string; spaceId: string; channelId: string;
    principal: MessagePrincipal; sequence?: number; messageId?: string;
    responded?: boolean; respondedMessageId?: string;
    freshInkSeenAt?: string; freshInkSeenBlocks?: Record<string, string>;
  }): Promise<Record<string, unknown>> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    const commandId = bounded(input.commandId, "commandId");
    const requestDigest = digest(input.requestDigest, "requestDigest");
    const principal = { kind: input.principal.kind, id: bounded(input.principal.id, "principal.id") };
    const messageId = input.messageId === undefined ? undefined : bounded(input.messageId, "messageId");
    if (input.sequence !== undefined && (!Number.isSafeInteger(input.sequence) || input.sequence < 0)) {
      throw new MessageAuthorityError("invalid_command", 400, "sequence is invalid");
    }
    const freshInkInput = validateFreshInkAckInput(input);
    const hasFreshInkUpdate = freshInkInput.hasUpdate;
    // Only database facts are recorded here; live read/attention fanout follows
    // outside this boundary. A fresh session rechecks capability and idempotency
    // when a connection drops or hits a lock deadline before COMMIT (HUB-EZ),
    // and lost COMMIT replies reconcile strictly against this command's exact
    // idempotency receipt row version without replaying writes (HUB-HK).
    return this.inSpaceCommitCheck(requestId, "message.acknowledge", spaceId, async (transaction, confirmWith) => {
      const confirmAck = (name: string, writtenVersion?: string) => confirmWith({
        name,
        text: `SELECT TRUE AS confirmed FROM data.idempotency_keys
          WHERE space_id = $1 AND idempotency_key = $2
            AND command_kind = 'message-acknowledge' AND request_digest = $3
            ${writtenVersion !== undefined ? "AND xmin::text = $4 " : ""}AND expires_at > statement_timestamp()
          LIMIT 1`,
        values: writtenVersion !== undefined
          ? [spaceId, commandId, requestDigest, writtenVersion]
          : [spaceId, commandId, requestDigest],
        maxRows: 1,
      });
      await messageChannelCapability(transaction, { spaceId, channelId, principal },
        "message_viewer_state_update");
      await transaction.query({
        name: "message_ack_idempotency_lock_v1",
        text: `SELECT pg_advisory_xact_lock(
          hashtextextended('message-ack:' || $1::text || ':' || $2::text, 0))`,
        values: [spaceId, commandId], maxRows: 1,
      });
      const replay = await mutationReplay(transaction, {
        spaceId, commandId, commandKind: "message-acknowledge", requestDigest,
      }, "message_ack_idempotency_read_v1");
      if (replay) {
        confirmAck("message_ack_idempotency_replay_confirm_v1");
        const attention = principal.kind !== "user" ? undefined : await remainingAttention(transaction, spaceId,
          channelId, `user:${principal.id}`, Number(replay.ackedSequence) || 0);
        return compact({ ...replay, attention });
      }
      const committedSequence = await readObservedHead(transaction, "message_ack_head_v1", spaceId, channelId);
      let messageSequence: number | undefined;
      if (messageId !== undefined) {
        const targets = await transaction.query<QueryResultRow & { sequence: string | number }>({
          name: "message_ack_target_v1",
          text: `SELECT timeline_sequence AS sequence FROM data.messages
            WHERE space_id = $1 AND channel_id = $2 AND message_id = $3 LIMIT 1`,
          values: [spaceId, channelId, messageId], maxRows: 1,
        });
        if (!targets[0]) {
          throw new MessageAuthorityError("message_not_found", 404, "Acknowledged message does not exist in this channel");
        }
        messageSequence = Number(targets[0].sequence);
        if (input.sequence !== undefined && input.sequence !== messageSequence) {
          throw new MessageAuthorityError("invalid_command", 400, "sequence does not match messageId");
        }
      }
      const sequence = input.sequence ?? messageSequence ?? (hasFreshInkUpdate ? 0 : committedSequence);
      if (sequence > committedSequence) {
        throw new MessageAuthorityError("ack_ahead_of_commit", 409, "Cursor cannot exceed committed sequence");
      }
      const subjectId = `${principal.kind}:${principal.id}`;
      const now = new Date().toISOString();
      const { ackedSequence, advanced, version, nextReadAt, freshInkUpdated, freshInkReadState: mergedFreshInkState } =
        await upsertDeliveryCursorWithFreshInk(transaction, {
          spaceId, subjectId, channelId, sequence, now, freshInkInput, formatIso: iso,
        });
      const responded = input.responded === true && (await transaction.query({
        name: "message_ack_attention_respond_v2",
        text: `UPDATE data.message_attention SET awaiting_response=FALSE
          WHERE space_id=$1 AND subject_id=$2 AND channel_id=$3 AND awaiting_response
            AND CASE WHEN $5::text IS NULL THEN timeline_sequence<=$4 ELSE message_id=$5 END
          RETURNING message_id`,
        values: [spaceId, subjectId, channelId, ackedSequence,
          input.respondedMessageId === undefined ? null : bounded(input.respondedMessageId, "respondedMessageId")],
        maxRows: 10_000,
      })).length > 0;
      if (advanced || responded) {
        await transaction.query({
          name: "message_ack_attention_revision_v1",
          text: attentionRevisionUpsertSql("VALUES ($1,$2,$3,1,$4)"),
          values: [spaceId, subjectId, channelId, now], maxRows: 0,
        });
      }
      const result = compact({
        subjectId, channelId, ackedSequence, advanced, committedSequence, version,
        updatedAt: nextReadAt, freshInkUpdated, freshInkReadState: mergedFreshInkState,
        responded: responded ? true : undefined,
      });
      const [written] = await transaction.query<{ written_version: string }>({
        name: "message_ack_idempotency_write_v2",
        text: `INSERT INTO data.idempotency_keys (${MESSAGE_IDEMPOTENCY_COLS})
          VALUES ($1,$2,'message-acknowledge',$3,$4::jsonb,NULL,$5,$6)
          RETURNING xmin::text AS written_version`,
        values: [spaceId, commandId, requestDigest, JSON.stringify(result), now,
          new Date(Date.parse(now) + IDEMPOTENCY_TTL_MS).toISOString()], maxRows: 1,
      });
      if (typeof written?.written_version === "string" && written.written_version.length > 0) {
        confirmAck("message_ack_idempotency_confirm_v1", written.written_version);
      }
      const attention = principal.kind !== "user" ? undefined
        : await remainingAttention(transaction, spaceId, channelId, subjectId, ackedSequence);
      return compact({ ...result, attention });
    });
  }

  async listAnnotations(input: {
    requestId: string; spaceId: string; channelId: string; principal: MessagePrincipal;
    namespace?: string; annotationId?: string; messageId?: string; afterCreatedAt?: string;
  }): Promise<{ annotations: Record<string, unknown>[]; cursor: null }> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    const namespace = input.namespace ? bounded(input.namespace, "namespace", 160) : null;
    const messageId = input.messageId ? bounded(input.messageId, "messageId") : null;
    const afterCreatedAt = input.afterCreatedAt ? timestamp(input.afterCreatedAt, "afterCreatedAt") : null;
    const annotationId = input.annotationId ? bounded(input.annotationId, "annotationId") : null;
    const rows = await this.inSpaceSingleRead(requestId, "message.annotations", spaceId, (transaction) =>
      transaction.query<QueryResultRow>({
        // Channel-target rows are retired Channel memory, not message annotations.
        name: "message_annotations_list_v4",
        text: `WITH ${channelCapabilityInputCte("annotations_input", "$1", "$2", "$3", "$4")},
          annotation_rows AS (
            SELECT annotation_id, namespace, message_id, payload_json, author_user_id,
              author_label, version, created_at, updated_at FROM data.message_annotations
            WHERE EXISTS (SELECT 1 FROM authorized_channel)
              AND space_id = $1 AND channel_id = $2 AND target_kind <> 'channel'
              AND ($5::text IS NULL OR namespace = $5) AND ($6::text IS NULL OR message_id = $6)
              AND ($7::timestamptz IS NULL OR created_at > $7) AND ($8::text IS NULL OR annotation_id = $8)
            ORDER BY created_at, annotation_id LIMIT 200
          )
          SELECT COALESCE(granted.authorized, FALSE) AS channel_authorized,
            a.annotation_id, a.namespace, a.message_id, a.payload_json, a.author_user_id,
            a.author_label, a.version, a.created_at, a.updated_at
          FROM (SELECT 1) one LEFT JOIN authorized_channel granted ON TRUE LEFT JOIN annotation_rows a ON TRUE
          ORDER BY a.created_at, a.annotation_id`,
        values: [spaceId, channelId, principal.kind, principal.id, namespace, messageId, afterCreatedAt, annotationId], maxRows: 201,
      }));
    requireAuthorizedChannel(rows[0]?.channel_authorized, messageCapabilityError);
    return {
      annotations: rows.flatMap((row) => row.annotation_id === null ? [] : [{
        id: row.annotation_id, namespace: row.namespace!, target: { kind: "message", messageId: row.message_id },
        authorUserId: row.author_user_id!, authorLabel: row.author_label!, payload: row.payload_json!,
        version: Number(row.version), createdAt: iso(row.created_at!), updatedAt: iso(row.updated_at!),
      }]),
      cursor: null,
    };
  }

  /** Batch-reads verified byte sizes of inline `xmatrix:channel-media/` blobs held by this Channel inside an existing transaction. */
  async inlineChannelMediaSizesInTx(
    transaction: DatabaseTransaction,
    input: { spaceId: string; channelId: string; contentHashes: readonly string[] },
  ): Promise<ReadonlyMap<string, number>> {
    const hashes = [...new Set(input.contentHashes.filter((hash) => /^[0-9a-f]{64}$/u.test(hash)))].slice(0, 100);
    if (hashes.length === 0) return new Map();
    const rows = await transaction.query<QueryResultRow & { checksum: string; storage_key: string; byte_length: string | number }>({
      name: "message_inline_channel_media_sizes_v1",
      text: `SELECT o.checksum, o.storage_key, o.byte_length
        FROM data.content_refs r
        JOIN data.content_objects o ON o.space_id = r.space_id AND o.object_id = r.child_object_id
        WHERE r.space_id = $1 AND r.owner_kind = $2 AND r.owner_id = $3
          AND r.generation = 0 AND r.child_object_id = ANY($4::text[]) AND r.ref_id = ANY($5::text[])`,
      values: [
        input.spaceId, CHANNEL_MEDIA_OWNER_KIND, input.channelId,
        hashes.map((hash) => `sha256:${hash}`), hashes.map((hash) => channelMediaRefId(input.channelId, hash)),
      ],
      maxRows: hashes.length,
    });
    const sizes = new Map<string, number>();
    for (const row of rows) {
      const hash = typeof row.checksum === "string" ? row.checksum : "", bytes = Number(row.byte_length);
      if (/^[0-9a-f]{64}$/u.test(hash) && row.storage_key === `objects/${hash}` && Number.isSafeInteger(bytes) && bytes >= 1) {
        sizes.set(hash, bytes);
      }
    }
    return sizes;
  }

  /** Batch-reads verified byte sizes of inline `xmatrix:channel-media/` blobs held by this Channel. */
  async inlineChannelMediaSizes(input: {
    requestId: string; spaceId: string; channelId: string;
    contentHashes: readonly string[]; placement?: PostgresMessagePlacement;
  }): Promise<ReadonlyMap<string, number>> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    const hashes = [...new Set(input.contentHashes.filter((hash) => /^[0-9a-f]{64}$/u.test(hash)))].slice(0, 100);
    if (hashes.length === 0) return new Map();
    return this.inSpaceSingleRead(requestId, "message.inline-channel-media-sizes", spaceId,
      (transaction) => this.inlineChannelMediaSizesInTx(transaction, { spaceId, channelId, contentHashes: hashes }),
      input.placement);
  }

  private buildAttachmentAuthorityResult(
    row: QueryResultRow | undefined,
    input: {
      spaceId: string; channelId: string; messageId: string; attachmentId: string;
      expectedHash?: string;
      attachmentFields: (encodedBytes: number) => Record<string, unknown>;
    },
  ): Record<string, unknown> {
    requireAuthorizedChannel(row?.channel_authorized, messageCapabilityError);
    const unavailable = () => new MessageAuthorityError("message_attachment_not_found", 404, "Message attachment is not available");
    if (!row?.source_channel_id || !row.source_mode || !row.object_key || !row.content_hash || row.encoded_bytes === null) {
      throw unavailable();
    }
    const sourceChannelId = String(row.source_channel_id), sourceMode = String(row.source_mode);
    if (sourceChannelId !== input.channelId) {
      const metadata = (row.channel_metadata_json ?? {}) as Record<string, unknown>;
      if (metadata.kind !== "thread" || metadata.threadRootMessageId !== input.messageId || metadata.threadRootChannelId !== sourceChannelId) {
        throw unavailable();
      }
    }
    const contentHash = String(row.content_hash);
    const encodedBytes = Number(row.encoded_bytes);
    const validHash = input.expectedHash !== undefined
      ? contentHash === input.expectedHash : /^[a-f0-9]{64}$/u.test(contentHash);
    if (row.object_key !== `objects/${contentHash}` || !validHash || !Number.isSafeInteger(encodedBytes) || encodedBytes < 1) {
      throw new MessageAuthorityError("postgres_fact_invalid", 500, "Message attachment authority is corrupt");
    }
    return {
      channelId: input.channelId, messageId: input.messageId,
      visibilityScopeId: channelVisibilityScope({ mode: sourceMode, channelId: sourceChannelId, spaceId: input.spaceId }),
      attachment: input.attachmentFields(encodedBytes),
      object: { objectKey: String(row.object_key), contentHash, encodedBytes, checksum: contentHash },
    };
  }

  async attachmentAuthority(input: {
    requestId: string; spaceId: string; channelId: string; messageId: string;
    attachmentId: string; principal: MessagePrincipal; placement?: PostgresMessagePlacement;
  }): Promise<Record<string, unknown>> {
    const { requestId, spaceId, channelId, principal, messageId } = messageIdentity(input);
    const attachmentId = bounded(input.attachmentId, "attachmentId");
    const inlineMedia = attachmentId.startsWith("cm-")
      ? parseChannelMedia(`${CHANNEL_MEDIA_SCHEME}${attachmentId.slice(3)}`) : null;
    if (inlineMedia) {
      const [row] = await this.inSpaceSingleRead(requestId, "message.attachment-authority", spaceId,
        (transaction) => transaction.query<QueryResultRow>({
          name: "message_inline_channel_media_authority_v1",
          text: `WITH ${channelCapabilityInputCte("authority_input", "$1", "$2", "$6", "$7")},
            media_row AS (
              SELECT m.channel_id AS source_channel_id, c.mode AS source_mode,
                o.storage_key AS object_key, o.checksum AS content_hash, o.byte_length AS encoded_bytes
              FROM data.messages m
              JOIN data.channels c ON c.space_id = m.space_id AND c.channel_id = m.channel_id
              JOIN data.content_refs r ON r.space_id = m.space_id AND r.owner_kind = $4 AND r.owner_id = m.channel_id
                AND r.child_object_id = $5 AND r.ref_id = 'channel-media:' || m.channel_id || ':' || $8 AND r.generation = 0
              JOIN data.content_objects o ON o.space_id = r.space_id AND o.object_id = r.child_object_id
              WHERE EXISTS (SELECT 1 FROM authorized_channel)
                AND m.space_id = $1 AND m.message_id = $3 AND m.deleted_at IS NULL AND m.recalled_at IS NULL LIMIT 1
            )
            SELECT COALESCE(granted.authorized, FALSE) AS channel_authorized, granted.metadata_json AS channel_metadata_json,
              med.source_channel_id, med.source_mode, med.object_key, med.content_hash, med.encoded_bytes
            FROM (SELECT 1) one LEFT JOIN authorized_channel granted ON TRUE LEFT JOIN media_row med ON TRUE`,
          values: [spaceId, channelId, messageId, CHANNEL_MEDIA_OWNER_KIND,
            `sha256:${inlineMedia.contentHash}`, principal.kind, principal.id, inlineMedia.contentHash], maxRows: 1,
        }), input.placement);
      return this.buildAttachmentAuthorityResult(row, {
        spaceId, channelId, messageId, attachmentId, expectedHash: inlineMedia.contentHash,
        attachmentFields: (size) => ({ id: attachmentId, name: inlineMedia.file, mimeType: inlineMedia.mimeType, size, version: 1 }),
      });
    }
    const [row] = await this.inSpaceSingleRead(requestId, "message.attachment-authority", spaceId,
      (transaction) => transaction.query<QueryResultRow>({
        name: "message_attachment_authority_v2",
        text: `WITH ${channelCapabilityInputCte("authority_input", "$1", "$2", "$5", "$6")},
          attachment_row AS (
            SELECT a.channel_id AS source_channel_id, c.mode AS source_mode, a.object_key,
              a.content_hash, a.encoded_bytes, a.mime_type, a.name, a.presentation_residual_json, a.version
            FROM data.message_attachment_refs a
            JOIN data.messages m ON m.space_id = a.space_id AND m.message_id = a.message_id
            JOIN data.channels c ON c.space_id = a.space_id AND c.channel_id = a.channel_id
            WHERE EXISTS (SELECT 1 FROM authorized_channel) AND a.space_id = $1 AND a.message_id = $3
              AND a.attachment_id = $4 AND m.deleted_at IS NULL AND m.recalled_at IS NULL LIMIT 1
          )
          SELECT COALESCE(granted.authorized, FALSE) AS channel_authorized, granted.metadata_json AS channel_metadata_json,
            att.source_channel_id, att.source_mode, att.object_key, att.content_hash,
            att.encoded_bytes, att.mime_type, att.name, att.presentation_residual_json, att.version
          FROM (SELECT 1) one LEFT JOIN authorized_channel granted ON TRUE LEFT JOIN attachment_row att ON TRUE`,
        values: [spaceId, channelId, messageId, attachmentId, principal.kind, principal.id], maxRows: 1,
      }), input.placement);
    return this.buildAttachmentAuthorityResult(row, {
      spaceId, channelId, messageId, attachmentId,
      attachmentFields: (size) => {
        if (!row?.mime_type || !row.name || row.version === null) {
          throw new MessageAuthorityError("message_attachment_not_found", 404, "Message attachment is not available");
        }
        const version = Number(row.version);
        if (!Number.isSafeInteger(version) || version < 1) {
          throw new MessageAuthorityError("postgres_fact_invalid", 500, "Message attachment authority is corrupt");
        }
        return {
          id: attachmentId, name: String(row.name), mimeType: String(row.mime_type),
          size, version, ...(row.presentation_residual_json as Record<string, unknown> | null),
        };
      },
    });
  }

  async liveDeliveryRouting(input: { requestId: string; spaceId: string; channelId: string; messageId: string }): Promise<MessageLiveRouting> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    const messageId = bounded(input.messageId, "messageId");
    return this.inSpaceSingleReadStatements(requestId, "message.live-routing", spaceId, async (transaction) => {
      const [message] = await transaction.query<QueryResultRow & { author_kind: string; author_id: string }>({
        name: "message_live_routing_source_v1",
        text: `SELECT m.author_kind, m.author_id, c.metadata_json FROM data.messages m
          JOIN data.channels c ON c.space_id = m.space_id AND c.channel_id = m.channel_id
          WHERE m.space_id = $1 AND m.channel_id = $2 AND m.message_id = $3 AND m.deleted_at IS NULL LIMIT 1`,
        values: [spaceId, channelId, messageId], maxRows: 1,
      });
      if (!message) throw new MessageAuthorityError("message_not_found", 404, "Message not found");
      const attention = await transaction.query<QueryResultRow & { subject_id: string; kind: string }>({
        name: "message_live_routing_attention_v1",
        text: `SELECT subject_id, kind FROM data.message_attention WHERE space_id = $1
          AND channel_id = $2 AND message_id = $3 AND subject_id LIKE 'user:%' ORDER BY subject_id LIMIT 10000`,
        values: [spaceId, channelId, messageId], maxRows: 10_000,
      });
      return messageLiveRouting(transaction, spaceId, channelId, attention, message.author_kind === "user" ? message.author_id : undefined);
    });
  }

  async liveRecipientUserIds(input: { requestId: string; spaceId: string; channelId: string }): Promise<string[]> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    return this.inSpaceSingleRead(requestId, "message.live-recipients", spaceId,
      (transaction) => liveRecipientUserIds(transaction, spaceId, channelId));
  }

  async liveAgentPresence(input: {
    requestId: string; spaceId: string; channelId: string; instanceIds?: readonly string[];
  }): Promise<{ recipientUserIds: string[]; memberPresence: Record<string, ChannelMemberPresence>; instanceRecords: AgentInstanceRecord[] }> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    return this.inSpaceSingleReadStatements(requestId, "message.live-agent-presence", spaceId, async (transaction) => {
      const recipientUserIds = await liveRecipientUserIds(transaction, spaceId, channelId);
      const instances = await readChannelInstances(transaction, spaceId, [channelId], input.instanceIds);
      return { recipientUserIds, memberPresence: instances.memberPresence.get(channelId) ?? {},
        instanceRecords: instances.records.get(channelId) ?? [] };
    });
  }

  /** The Channel's live audience as it stands now: who may read it, and whose cells hold its Instances. */
  async liveAudience(input: { requestId: string; spaceId: string; channelId: string }): Promise<ChannelLiveAudience> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    return this.inSpaceSingleRead(requestId, "message.live-audience", spaceId, (transaction) => liveChannelAudience(transaction, spaceId, channelId));
  }

  async searchCandidates(input: MessageSearchCandidatesInput): Promise<MessageSearchCandidate[]> {
    if (input.principal.kind !== "user" && input.principal.kind !== "agent") {
      throw new MessageAuthorityError("invalid_principal", 400, "principal is invalid");
    }
    const spaceId = bounded(input.spaceId, "spaceId"), principalId = bounded(input.principal.id, "principal.id");
    const limit = parseBoundedLimit(input.limit, -1, MAX_SEARCH_CANDIDATE_PAGE,
      () => new MessageAuthorityError("invalid_request", 400, "Search candidate limit is invalid"));
    const beforeRank = input.beforeRank === undefined ? null : bounded(input.beforeRank, "beforeRank");
    const channelId = input.channelId === undefined ? null : bounded(input.channelId, "channelId");
    const authorKind = input.authorKind ?? null;
    if (authorKind !== null && authorKind !== "user" && authorKind !== "agent") {
      throw new MessageAuthorityError("invalid_request", 400, "Search author is invalid");
    }
    const authorId = authorKind === "user" ? bounded(input.authorId, "authorId") : null;
    // Wrapped in IS TRUE across a Space so PostgreSQL stays on a hashed probe of readable Channels.
    const readable = channelId === null
      ? "(m.channel_id IN (SELECT channel_id FROM readable)) IS TRUE"
      : "m.channel_id IN (SELECT channel_id FROM readable)";
    const rows = await this.inSpaceSingleRead(input.requestId, "message.search", spaceId,
      (transaction) => transaction.query<QueryResultRow>({
      name: channelId === null ? "message_search_candidates_v5" : "message_search_channel_candidates_v5",
      text: `WITH search_input AS (
          SELECT $1::text AS space_id, $2::text AS principal_kind, $3::text AS principal_id
        ), ${catalogPrincipalContextCte("search_input")},
        readable AS MATERIALIZED (
          SELECT c.channel_id FROM data.channels c CROSS JOIN search_input CROSS JOIN principal_context context
          WHERE c.space_id=search_input.space_id
            AND ($6::text IS NULL OR c.channel_id=$6 OR (c.metadata_json->>'kind'='thread' AND c.metadata_json->>'threadRootChannelId'=$6))
            AND ${catalogReadChannelPredicateFromContext({
              channelAlias: "c", principalKindSql: "search_input.principal_kind",
              principalIdSql: "search_input.principal_id", contextAlias: "context",
            })}
        )
        SELECT m.message_id,m.channel_id,m.timeline_sequence,m.entity_version,m.search_rank_sequence,
          m.author_kind,m.author_id,m.payload_bundle_base64,m.legacy_body,m.attachments_json,m.sent_at
        FROM data.messages m
        WHERE m.space_id=$1 AND ${readable} AND m.deleted_at IS NULL AND m.recalled_at IS NULL
          AND ($4::text IS NULL OR m.search_rank_sequence < $4)
          AND ($7::text IS NULL OR m.author_kind=$7) AND ($8::text IS NULL OR m.author_id=$8)
        ORDER BY m.search_rank_sequence DESC LIMIT $5`,
      values: [spaceId, input.principal.kind, principalId, beforeRank, limit, channelId, authorKind, authorId],
      maxRows: limit,
    }));
    return rows.map((row) => ({
      messageId: String(row.message_id), channelId: String(row.channel_id),
      timelineSequence: Number(row.timeline_sequence), entityVersion: Number(row.entity_version),
      searchRankSequence: String(row.search_rank_sequence), authorKind: String(row.author_kind),
      authorId: String(row.author_id),
      payloadBundleBase64: typeof row.payload_bundle_base64 === "string" ? row.payload_bundle_base64 : null,
      legacyBody: typeof row.legacy_body === "string" ? row.legacy_body : null,
      attachmentNames: attachmentNamesOf(row.attachments_json),
      sentAt: new Date(row.sent_at as string).toISOString(),
    }));
  }

  private async withOwnedSession<T>(work: (repo: PostgresMessageRepository) => Promise<T>): Promise<T> {
    if (this.ownsRequestSession) return work(this);
    const session = this.database.openSession();
    try {
      return await work(new PostgresMessageRepository(session, true));
    } finally {
      await session.close();
    }
  }

  async history(input: MessageHistoryInput): Promise<MessageHistoryPage> {
    return this.withOwnedSession((repo) => repo.historyInSession(input));
  }

  /**
   * One history page in one fenced statement: the Space placement fence, the
   * reader's Channel capability, the bounded page, its authorized Thread
   * summaries and the Channel's head counters, all from one snapshot. Only a
   * page that still carries legacy attachment edges or tombstoned authors
   * needs a further read, fenced the same way.
   */
  private async historyInSession(input: MessageHistoryInput): Promise<MessageHistoryPage> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    const bad = (msg: string) => new MessageAuthorityError("invalid_request", 400, msg);
    const limit = Math.min(input.limit ?? 50, MAX_HISTORY_PAGE);
    const order = input.order ?? "sequence";
    if (order !== "sequence" && order !== "position") throw bad("History order is invalid");
    const selectedBounds = [
      input.before, input.beforeSequence, input.afterSequence,
      input.beforePosition, input.afterPosition, input.messageId, input.documentEndpoints,
    ].filter((value) => value !== undefined).length;
    if (!Number.isSafeInteger(limit) || limit < 1 || selectedBounds > 1) throw bad("History bounds are invalid");
    if (order === "position" && (input.before !== undefined || input.beforeSequence !== undefined || input.afterSequence !== undefined)) {
      throw bad("Position order requires position cursors");
    }
    if (order === "sequence" && (input.documentEndpoints !== undefined || input.beforePosition !== undefined || input.afterPosition !== undefined ||
        input.beforeMessageId !== undefined || input.afterMessageId !== undefined)) {
      throw bad("Position cursors require order=position");
    }
    if ((input.beforeMessageId !== undefined && input.beforePosition === undefined) ||
        (input.afterMessageId !== undefined && input.afterPosition === undefined)) {
      throw bad("Position tie-breaker requires matching position cursor");
    }
    if (input.authorKind !== undefined && !["user", "agent", "app"].includes(input.authorKind)) throw bad("History author is invalid");
    const beforeTime = input.before === undefined ? null : new Date(input.before);
    if (beforeTime && !Number.isFinite(beforeTime.getTime())) throw bad("History before timestamp is invalid");
    const before = input.beforeSequence === undefined ? null : positive(input.beforeSequence, "beforeSequence");
    const after = input.afterSequence === undefined ? null : nonnegative(input.afterSequence, "afterSequence");
    const beforePosition = input.beforePosition ?? null;
    const afterPosition = input.afterPosition ?? null;
    if ((beforePosition !== null && !isValidMessagePosition(beforePosition)) ||
        (afterPosition !== null && !isValidMessagePosition(afterPosition))) throw bad("History position cursor is invalid");
    const beforeMessageId = input.beforeMessageId === undefined ? null : bounded(input.beforeMessageId, "beforeMessageId");
    const afterMessageId = input.afterMessageId === undefined ? null : bounded(input.afterMessageId, "afterMessageId");
    const context = await this.placementContext(requestId, "message.history", spaceId, undefined, input.resolvedPlacement);
    const read = <T>(callback: (transaction: DatabaseTransaction) => Promise<T>) =>
      this.database.transaction({ ...context, statement: "single_read" }, callback);
    const forward = order === "position" ? afterPosition !== null : after !== null;
    const direction = forward ? "ASC" : "DESC";
    const expandFoldCap = !forward && order === "position" && input.expandFoldedTo !== undefined
      ? Math.min(MAX_HISTORY_PAGE, Math.max(limit, input.expandFoldedTo)) : limit;
    if (!Number.isSafeInteger(expandFoldCap) || expandFoldCap < limit || expandFoldCap > MAX_HISTORY_PAGE) {
      throw bad("History fold scan limit is invalid");
    }
    const useSingleQueryFoldExpand = expandFoldCap > limit;
    const effectivePositionSql = effPosSql();
    const baseValues: unknown[] = [
      spaceId, channelId, principal.kind, principal.id, limit, limit + 1, `${principal.kind}:${principal.id}`,
    ];
    // Emit branch-free, cursor-specific prepared statements so PostgreSQL uses
    // `messages_channel_position_idx` / `messages_channel_history_idx` as a direct
    // B-tree Index Cond even under cached generic plans (no `IS NULL OR` filters
    // and no ASC/DESC prepared-statement name collisions).
    const authorSuffix = input.authorKind !== undefined ? "_author" : "";
    const extraPredicates: string[] = [];
    const extraValues: unknown[] = [];
    const pushParam = (value: unknown): string => {
      extraValues.push(value);
      return `$${baseValues.length + extraValues.length}`;
    };
    let queryName: string;
    let shownOrderSql: string;
    let outerOrderSql: string;
    let pageOrderSql: string;
    if (order === "position") {
      const posCursor = beforePosition !== null
        ? { dir: "before", op: "<", pos: beforePosition, id: beforeMessageId }
        : afterPosition !== null
          ? { dir: "after", op: ">", pos: afterPosition, id: afterMessageId }
          : null;
      if (input.documentEndpoints) {
        // Resolve both ends within the same authorized snapshot as the page.
        // The caller may have dragged backwards. Never guess at the tail.
        const first = pushParam(bounded(input.documentEndpoints[0], "documentAnchor"));
        const last = pushParam(bounded(input.documentEndpoints[1], "documentFocus"));
        extraPredicates.push(`AND (${effectivePositionSql}, message_id COLLATE "C") <= (
          SELECT ${effectivePositionSql}, message_id COLLATE "C" FROM data.messages
          WHERE space_id = $1 AND channel_id = $2 AND deleted_at IS NULL
            AND message_id IN (${first}::text, ${last}::text)
          ORDER BY ${effectivePositionSql} DESC, message_id COLLATE "C" DESC LIMIT 1
        )`);
        queryName = `message_history_document_ends${authorSuffix}_v1`;
      } else if (posCursor) {
        const posParam = pushParam(posCursor.pos);
        if (posCursor.id !== null) {
          const idParam = pushParam(posCursor.id);
          extraPredicates.push(`AND (${effectivePositionSql}, message_id COLLATE "C") ${posCursor.op} (${posParam}::text COLLATE "C", ${idParam}::text COLLATE "C")`);
          queryName = `message_history_position_${posCursor.dir}_pair${authorSuffix}_v3`;
        } else {
          extraPredicates.push(`AND ${effectivePositionSql} ${posCursor.op} (${posParam}::text COLLATE "C")`);
          queryName = `message_history_position_${posCursor.dir}_pos${authorSuffix}_v3`;
        }
      } else {
        queryName = `message_history_position_tail${authorSuffix}_v3`;
      }
      pageOrderSql = `${effectivePositionSql} ${direction}, (message_id COLLATE "C") ${direction}`;
      shownOrderSql = `${effPosSql("shown")} ${direction}, (shown.message_id COLLATE "C") ${direction}`;
      outerOrderSql = `${effPosSql("page")} ${direction}, (page.message_id COLLATE "C") ${direction}`;
    } else {
      if (before !== null) {
        extraPredicates.push(`AND timeline_sequence < ${pushParam(before)}::bigint`);
        queryName = `message_history_sequence_before${authorSuffix}_v7`;
      } else if (after !== null) {
        extraPredicates.push(`AND timeline_sequence > ${pushParam(after)}::bigint`);
        queryName = `message_history_sequence_after${authorSuffix}_v7`;
      } else if (beforeTime !== null) {
        extraPredicates.push(`AND sent_at < ${pushParam(beforeTime.toISOString())}::timestamptz`);
        queryName = `message_history_sequence_before_time${authorSuffix}_v7`;
      } else {
        queryName = `message_history_sequence_tail${authorSuffix}_v7`;
      }
      pageOrderSql = `timeline_sequence ${direction}`;
      shownOrderSql = `shown.timeline_sequence ${direction}`;
      outerOrderSql = `page.timeline_sequence ${direction}`;
    }
    if (input.messageId !== undefined) {
      extraPredicates.push(`AND message_id = ${pushParam(bounded(input.messageId, "messageId"))}::text`);
      queryName += "_by_id";
    }
    if (input.authorKind !== undefined) {
      extraPredicates.push(`AND author_kind = ${pushParam(input.authorKind)}::text`);
    }
    let expandFold: { readonly expandLimitParam: string; readonly expandExtraLimitParam: string } | undefined;
    if (useSingleQueryFoldExpand) {
      expandFold = {
        expandLimitParam: pushParam(expandFoldCap),
        expandExtraLimitParam: pushParam(expandFoldCap - limit),
      };
      queryName += "_fold_v4";
    }
    const rows = await read((transaction) => transaction.query<HistoryPageRow>({
      name: queryName,
      text: buildSingleChannelHistoryQuery({
        extraPredicatesSql: extraPredicates.join("\n            "),
        pageOrderSql,
        shownOrderSql,
        outerOrderSql,
        ...(expandFold ? { expandFold } : {}),
      }),
      values: [...baseValues, ...extraValues],
      maxRows: (useSingleQueryFoldExpand ? expandFoldCap : limit) + 1,
    }));
    const head = rows[0];
    requireAuthorizedChannel(head?.history_authorized, messageCapabilityError);
    const foldExpanded = Boolean(useSingleQueryFoldExpand && head?.fold_expanded);
    const effectiveLimit = foldExpanded ? expandFoldCap : limit;
    const pageRows = rows.filter((row): row is HistoryPageRow & MessageRow => row.message_id !== null);
    const page = pageRows.slice(0, effectiveLimit);
    if (!forward) page.reverse();
    const hasMore = pageRows.length > effectiveLimit;
    const threadRows: ThreadSummaryRow[] = page.flatMap((row) => row.thread_channel_id === null ? [] : [{
      root_message_id: row.message_id, thread_channel_id: row.thread_channel_id,
      thread_updated_at: row.thread_updated_at ?? "", reply_count: row.reply_count ?? 0,
      reply_rows: row.reply_rows ?? [],
    }]);
    // Each follow-up queries only when the page needs it; otherwise it is no round trip.
    await read((transaction) => hydrateHistoryAttachmentVersions(transaction, spaceId, channelId, page));
    await read((transaction) => hydrateTombstoneSenders(transaction, spaceId, [...page, ...threadRows.flatMap((row) => row.reply_rows)]));
    const threadSummaries = new Map(threadRows.map((row) => [row.root_message_id, serializeThreadSummary(row)]));
    return compact({
      messages: page.map((row) => compact({ ...serializeMessage(row), threadSummary: threadSummaries.get(row.message_id) })),
      hasMore, foldExpanded: foldExpanded ? true : undefined,
      principalAckedSequence: Number(head?.acknowledged_sequence ?? 0),
      principalFreshInkReadState: serializeFreshInkCursorRow(head),
      contentRevision: Number(head?.content_revision ?? 0),
      historyHeadSequence: Number(head?.history_head_sequence ?? 0),
    });
  }

  async outlineCandidates(input: MessageOutlineCandidatesInput): Promise<MessageOutlineCandidate[]> {
    return this.withOwnedSession((repo) => repo.outlineCandidatesInSession(input));
  }

  private async outlineCandidatesInSession(input: MessageOutlineCandidatesInput): Promise<MessageOutlineCandidate[]> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    const limit = parseBoundedLimit(input.limit, MAX_OUTLINE_CANDIDATE_SCAN, MAX_OUTLINE_CANDIDATE_SCAN,
      () => new MessageAuthorityError("invalid_request", 400, "Outline limit is invalid"));
    const rows = await this.inSpaceSingleRead(requestId, "message.outline", spaceId,
      (transaction) => transaction.query<QueryResultRow>({
      name: "message_outline_candidates_v2",
      text: `WITH ${channelCapabilityInputCte("outline_input", "$1", "$2", "$3", "$4")},
        outline_meta AS MATERIALIZED (
          SELECT COALESCE(granted.authorized, FALSE) AS outline_authorized FROM (SELECT 1) one LEFT JOIN authorized_channel granted ON TRUE
        ), outline_rows AS MATERIALIZED (
          SELECT message_id, timeline_sequence, position, author_kind, message_kind, payload_bundle_base64, legacy_body
          FROM data.messages
          WHERE EXISTS (SELECT 1 FROM authorized_channel) AND space_id = $1 AND channel_id = $2
            AND deleted_at IS NULL AND recalled_at IS NULL AND author_kind <> 'system'
            AND message_kind NOT IN ('${CHANNEL_ACTIVITY_MESSAGE_KIND}', '${CHANNEL_QUIET_MESSAGE_KIND}', 'event')
          ORDER BY ${effPosSql()} ASC, (message_id COLLATE "C") ASC LIMIT $5
        )
        SELECT meta.outline_authorized, r.message_id, r.timeline_sequence, r.position, r.author_kind,
          r.message_kind, r.payload_bundle_base64, r.legacy_body
        FROM outline_meta meta LEFT JOIN outline_rows r ON meta.outline_authorized
        ORDER BY ${effPosSql("r")} ASC, (r.message_id COLLATE "C") ASC`,
      values: [spaceId, channelId, principal.kind, principal.id, limit], maxRows: limit + 1,
    }), undefined, input.resolvedPlacement);
    requireAuthorizedChannel(rows[0]?.outline_authorized, messageCapabilityError);
    return rows.flatMap((row) => row.message_id == null ? [] : [{
      messageId: String(row.message_id), timelineSequence: Number(row.timeline_sequence),
      position: typeof row.position === "string" && row.position.length > 0 ? row.position : null,
      authorKind: String(row.author_kind), messageKind: String(row.message_kind),
      payloadBundleBase64: typeof row.payload_bundle_base64 === "string" ? row.payload_bundle_base64 : null,
      legacyBody: typeof row.legacy_body === "string" ? row.legacy_body : null,
    }]);
  }
}
