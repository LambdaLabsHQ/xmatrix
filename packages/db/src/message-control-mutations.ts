import { openDocumentCrdt } from "./document-crdt.js";
import { reanchorDocumentCommentAnnotationsInTx } from "./message-comment-reanchor.js";
import { commitFlowBlockInTx } from "./document-comment-write.js";
import { retryTransactionBeforeCommit } from "./transaction-recovery.js";
import { singleReadStatements } from "./single-read-statements.js";
import {
  syncChannelDocumentBlockInTx,
  syncChannelDocumentHeadInTx,
} from "./document-comment-control.js";
import { recordMessageAskAtAppend } from "./message-asks.js";
import { authorizeDingTalkEffect, finishDingTalkEffect, type DingTalkEffectAuthority } from "./dingtalk-effect-authority.js";
import { agentRunForbiddenReason, lockAgentRunChannels } from "./agent-channel-access.js";
import type { QueryResultRow } from "pg";
import { resolveMessageAgentTargets } from "./message-agent-targets.js";
import { channelStopScope, fenceChannelRunsForStop } from "./channel-stop-fence.js";
import { messageIsSpeech, messageSpeechSql } from "./message-attention-wait.js";
import { registrationAccess } from "./agent-registration-rows.js";
import { registrationResourcesWithinOwnerScope } from "./registration-repository-authority.js";
import { firstMessageSummonId, messageAuthoredForActor, authorizeMessageInvocationSelections, bodyWithoutInvocationSelections, messageSummons, prepareEditInvocationTargetsJson } from "./message-invocation-selections.js";
import { CHANNEL_QUIET_MESSAGE_KIND, parseRegistrationResourceLimits, validateRegistrationAdmission, type MessageCommitReceipt } from "@xmatrix/protocol";
import { defaultMessagePosition, channelVisibilityScope } from "@xmatrix/protocol";
import { atomicAttentionTargets, MAX_ATTENTION_TARGETS } from "./message-attention-targets.js";
import { resolveMessageWorkTarget } from "./message-work-target.js";

import type { DatabaseTransaction } from "./contracts.js";
import { channelCapabilityCte, channelCapabilityPredicate, requireAuthorizedChannel } from "./channel-capability-policy.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import { assertNoDuplicateSettledRecoveryOps, normalizeDocumentRecoveryOpIds, settleDocumentRecoveryOpsInTx } from "./document-settled-ops.js";
import { storedMessagePreview } from "./message-preview.js";
import { hydrateTombstoneSenders } from "./message-history-tombstone-senders.js";
import type { MessageRow as StoredMessageRow } from "./message-row.js";
import { allocateBlockPosition, effectiveMessagePosition, finalizeMoveCommit, lockChannelMoves, resolveBlockPlacement, serializeMoveProvenance, type MessageMoveProvenanceRow, type MessageMoveRecord, type MovedChildTransition } from "./message-move.js";

import { editMutationPayload } from "./message-edited-since.js";

import {
  IDEMPOTENCY_TTL_MS,
  MESSAGE_MUTATION_ACCESS,
  PostgresMessageRepositoryCore,
  activeAppendPrincipal,
  applyMessageEditRowUpdate,
  applyMessageTombstoneRowUpdate,
  billedAuthor,
  bounded,
  channelRequest,
  digest,
  effectiveAppendPrincipal,
  finalizeMutation,
  isBillableMessage,
  iso,
  messageCapabilityError,
  messageChannelCapability,
  messageIdentity,
  messageLiveRouting,
  messageMutation,
  messageScope,
  mutableMessage,
  mutableMessagesBatch,
  mutationReplay,
  nonnegative,
  normalizeMessageCreateEvent,
  optionalMutationLiveRouting,
  parseAgentRunProof,
  parsePlacementTargetIds,
  positive,
  preparedDigests,
  publishedResult,
  recordMessageBlockRevision,
  replierPresentation,
  serializeMessage,
  timestamp,
  type AppendAgentAuthorizeRow,
  type AppendAgentProbeRow,
  type AppendCommittedFactsRow,
  type AppendPostgresMessage,
  type AppendPreflightRow,
  type MessageEditFamily,
  type MessageMoveCommandBase,
  type MessageMutationAccess,
  type MessageMutationFamily,
  type MessagePrincipal,
  type MessagePublishRow,
  type MessageRow,
  type MutableMessageRow,
  type PostgresMessageMutationBase,
  type PostgresMessagePlacement,
  type PostgresMessageSenderIdentity,
  type PostgresMessageSequenceReservation,
  type PreparedAppendContextRow,
  type PreparedPostgresMessageAppend,
  type PreparedPostgresMessageRecord,
} from "./message-control-shared.js";

export class PostgresMessageMutationRepository extends PostgresMessageRepositoryCore {
  async observedHead(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    principal: MessagePrincipal;
    runProof?: AppendPostgresMessage["runProof"];
  }): Promise<{ sequence: number; principal: MessagePrincipal }> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    return this.inSpace(requestId, "message.observed-head", spaceId, async (transaction) => {
      const authorized = await activeAppendPrincipal(transaction, {
        spaceId, channelId, principal, runProof: input.runProof,
      });
      const rows = await transaction.query<QueryResultRow & { sequence: string | number }>({
        name: "message_observed_head_v1",
        text: `SELECT COALESCE(MAX(timeline_sequence), 0) AS sequence FROM data.messages
          WHERE space_id = $1 AND channel_id = $2`,
        values: [spaceId, channelId], maxRows: 1,
      });
      return { sequence: Number(rows[0]?.sequence ?? 0), principal: authorized.principal };
    });
  }

  async prepareAppend(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    principal: MessagePrincipal;
    senderPrincipal?: MessagePrincipal;
    runProof?: AppendPostgresMessage["runProof"];
    placement?: PostgresMessagePlacement;
    workTarget?: {
      body: string;
      senderKind: "user" | "agent";
      senderInstanceId?: string;
      replyToMessageId?: string;
    };
  }): Promise<PreparedPostgresMessageAppend> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    const senderPrincipal = input.senderPrincipal
      ? { kind: input.senderPrincipal.kind, id: bounded(input.senderPrincipal.id, "senderPrincipal.id") }
      : undefined;
    return this.retryInSpace(requestId, "message.prepare-append", spaceId, async (transaction) => {
      if (!input.runProof && senderPrincipal &&
          senderPrincipal.kind === principal.kind && senderPrincipal.id === principal.id) {
        const row = (await transaction.query<PreparedAppendContextRow>({
          name: "message_prepare_context_v9",
          text: `WITH message_input AS (
              SELECT $1::text AS space_id,$2::text AS channel_id,
                $3::text AS principal_kind,$4::text AS principal_id
            ), ${channelCapabilityCte({ capability: "message_active_command_preflight",
              inputCte: "message_input" })}, sender_identity AS (
              SELECT jsonb_build_object('kind','user','id',member.user_id,
                'email',member.email,'displayName',COALESCE(profile.name,member.display_name),
                'avatarUrl',profile.image,
                'version',member.version) AS value
              FROM data.space_members member
              LEFT JOIN control.auth_users profile ON profile.id=member.user_id
              WHERE $3='user' AND member.space_id=$1 AND member.user_id=$4
              UNION ALL
              SELECT jsonb_build_object('kind','agent','id',instance.instance_id,
                'name',registration.display_name,'runtime',registration.harness,
                'ownerUserId',binding.owner_user_id,'ownerEmail',owner.email,
                'metadata',jsonb_build_object('presetId',registration.harness,'identityKind','instance'),
                'version',registration.version) AS value
              FROM data.instances instance
              JOIN data.run_agent_registrations binding ON binding.run_id=instance.run_id
              JOIN data.space_agent_registrations registration ON registration.space_id=binding.space_id
                AND registration.owner_user_id=binding.owner_user_id AND registration.machine_id=binding.machine_id
                AND registration.harness=binding.harness
              LEFT JOIN data.space_members owner ON owner.space_id=binding.space_id
                AND owner.user_id=binding.owner_user_id
              WHERE $3='agent' AND binding.space_id=$1 AND instance.instance_id=$4
            )
            SELECT COALESCE((SELECT MAX(message.timeline_sequence) FROM data.messages message
                WHERE message.space_id=$1 AND message.channel_id=$2),0) AS sequence,
              (SELECT value FROM sender_identity LIMIT 1) AS sender_identity,
              authorized AS channel_authorized
            FROM authorized_channel`,
          values: [spaceId, channelId, principal.kind, principal.id], maxRows: 1,
        }))[0];
        requireAuthorizedChannel(row?.channel_authorized, messageCapabilityError);
        if (!row.sender_identity) throw new MessageAuthorityError(
          "message_sender_unavailable", 409, "Message sender is unavailable",
        );
        const workTarget = input.workTarget
          ? await resolveMessageWorkTarget(transaction, {
              spaceId,
              channelId,
              ...input.workTarget,
              senderInstanceId: input.workTarget.senderInstanceId ?? (principal.kind === "agent" ? principal.id : undefined),
            })
          : undefined;
        return {
          sequence: Number(row.sequence),
          principal,
          senderIdentity: row.sender_identity as unknown as PostgresMessageSenderIdentity,
          ...(workTarget ? { workTarget } : {}),
        };
      }
      const authorized = await activeAppendPrincipal(transaction, {
        spaceId, channelId, principal, runProof: input.runProof,
      });
      let senderIdentity: PostgresMessageSenderIdentity | undefined;
      if (senderPrincipal) {
        if (senderPrincipal.kind !== authorized.principal.kind ||
            senderPrincipal.id !== authorized.principal.id) {
          await messageChannelCapability(transaction,
            { spaceId, channelId, principal: senderPrincipal },
            "message_active_command_preflight");
        }
        senderIdentity = await this.senderIdentityTransaction(
          transaction, spaceId, senderPrincipal,
        );
      }
      const rows = await transaction.query<QueryResultRow & { sequence: string | number }>({
        name: "message_prepare_observed_head_v1",
        text: `SELECT COALESCE(MAX(timeline_sequence), 0) AS sequence FROM data.messages
          WHERE space_id = $1 AND channel_id = $2`,
        values: [spaceId, channelId], maxRows: 1,
      });
      const workTarget = input.workTarget
        ? await resolveMessageWorkTarget(transaction, {
            spaceId,
            channelId,
            ...input.workTarget,
            senderInstanceId: input.workTarget.senderInstanceId ?? authorized.agentRunIdentity?.instanceId,
          })
        : undefined;
      return {
        sequence: Number(rows[0]?.sequence ?? 0),
        principal: authorized.principal,
        ...(senderIdentity ? { senderIdentity } : {}),
        ...(authorized.agentRunIdentity
          ? { agentRunIdentity: authorized.agentRunIdentity }
          : {}),
        ...(workTarget ? { workTarget } : {}),
      };
    }, input.placement);
  }

  async reserveAppendSequence(input: {
    requestId: string;
    commandId: string;
    spaceId: string;
    channelId: string;
    observedPostgresHead: number;
    placement?: PostgresMessagePlacement;
  }): Promise<PostgresMessageSequenceReservation> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    const commandId = bounded(input.commandId, "commandId");
    const observedPostgresHead = nonnegative(input.observedPostgresHead, "observedPostgresHead");
    return this.retryInSpace(requestId, "message.reserve-sequence", spaceId, async (transaction) => {
      const existing = (await transaction.query<QueryResultRow & {
        channel_id: string; sequence: string | number; state: "reserved" | "committed";
      }>({
        name: "message_sequence_reservation_read_v1",
        text: `SELECT channel_id,sequence,state FROM data.message_sequence_reservations
          WHERE space_id=$1 AND command_id=$2 LIMIT 1`,
        values: [spaceId, commandId], maxRows: 1,
      }))[0];
      let collidedSequence: number | undefined;
      if (existing) {
        if (existing.channel_id !== channelId) throw new MessageAuthorityError(
          "idempotency_conflict", 409, "Command id was reused",
        );
        const existingSequence = Number(existing.sequence);
        if (!Number.isSafeInteger(existingSequence) || existingSequence < 1) {
          throw new MessageAuthorityError(
            "message_sequence_unavailable", 503, "Message sequence is unavailable", true,
          );
        }
        if (existing.state === "committed") {
          return { sequence: existingSequence, state: existing.state };
        }
        const occupied = (await transaction.query<QueryResultRow>({
          name: "message_sequence_reservation_collision_v1",
          text: `SELECT message_id FROM data.messages
            WHERE space_id=$1 AND channel_id=$2 AND timeline_sequence=$3 LIMIT 1`,
          values: [spaceId, channelId, existingSequence], maxRows: 1,
        }))[0];
        if (!occupied) return { sequence: existingSequence, state: existing.state };
        collidedSequence = existingSequence;
      }
      const allocated = (await transaction.query<QueryResultRow & {
        allocated_sequence: string | number;
      }>({
        name: "message_sequence_allocate_v1",
        text: `INSERT INTO data.channel_message_sequences
            (space_id,channel_id,allocated_sequence,confirmed_sequence,updated_at)
          VALUES ($1,$2,$3::bigint+1,$3::bigint,$4)
          ON CONFLICT (space_id,channel_id) DO UPDATE SET
            allocated_sequence=GREATEST(
              data.channel_message_sequences.allocated_sequence,$3::bigint
            )+1,
            updated_at=EXCLUDED.updated_at
          RETURNING allocated_sequence`,
        values: [spaceId, channelId, observedPostgresHead, new Date().toISOString()], maxRows: 1,
      }))[0];
      const sequence = Number(allocated?.allocated_sequence);
      if (!Number.isSafeInteger(sequence) || sequence < 1) throw new MessageAuthorityError(
        "message_sequence_unavailable", 503, "Message sequence is unavailable", true,
      );
      const now = new Date();
      const inserted = (await transaction.query<QueryResultRow & {
        channel_id: string; sequence: string | number; state: "reserved" | "committed";
      }>({
        name: collidedSequence === undefined
          ? "message_sequence_reservation_insert_v1"
          : "message_sequence_reservation_reallocate_v2",
        text: collidedSequence === undefined
          ? `INSERT INTO data.message_sequence_reservations
              (space_id,command_id,channel_id,sequence,state,fact_digest,created_at,updated_at,expires_at)
            VALUES ($1,$2,$3,$4,'reserved',NULL,$5,$5,$6)
            ON CONFLICT (space_id,command_id) DO NOTHING
            RETURNING channel_id,sequence,state`
          // Every parameter must appear in the statement: PostgreSQL cannot
          // type one it never reads, and refuses the whole reallocation.
          : `UPDATE data.message_sequence_reservations SET sequence=$4,updated_at=$5
            WHERE space_id=$1 AND command_id=$2 AND channel_id=$3
              AND sequence=$6 AND state='reserved' AND fact_digest IS NULL
            RETURNING channel_id,sequence,state`,
        values: collidedSequence === undefined
          ? [spaceId, commandId, channelId, sequence, now.toISOString(),
              new Date(now.getTime() + IDEMPOTENCY_TTL_MS).toISOString()]
          : [spaceId, commandId, channelId, sequence, now.toISOString(), collidedSequence],
        maxRows: 1,
      }))[0];
      if (inserted) return { sequence: Number(inserted.sequence), state: inserted.state };
      const raced = (await transaction.query<QueryResultRow & {
        channel_id: string; sequence: string | number; state: "reserved" | "committed";
      }>({
        name: "message_sequence_reservation_race_read_v1",
        text: `SELECT channel_id,sequence,state FROM data.message_sequence_reservations
          WHERE space_id=$1 AND command_id=$2 LIMIT 1`,
        values: [spaceId, commandId], maxRows: 1,
      }))[0];
      if (!raced || raced.channel_id !== channelId) throw new MessageAuthorityError(
        "idempotency_conflict", 409, "Command id was reused",
      );
      return { sequence: Number(raced.sequence), state: raced.state };
    }, input.placement);
  }

  private async senderIdentityTransaction(
    transaction: DatabaseTransaction,
    spaceId: string,
    principal: MessagePrincipal,
  ): Promise<PostgresMessageSenderIdentity> {
    if (principal.kind === "user") {
      const row = (await transaction.query<QueryResultRow>({
        name: "message_sender_user_identity_v2",
        text: `SELECT member.user_id,member.email,COALESCE(profile.name,member.display_name) AS display_name,
            profile.image AS avatar_url,
            member.version
          FROM data.space_members member
          LEFT JOIN control.auth_users profile ON profile.id=member.user_id
          WHERE member.space_id=$1 AND member.user_id=$2 LIMIT 1`,
        values: [spaceId, principal.id], maxRows: 1,
      }))[0];
      if (!row) throw new MessageAuthorityError(
        "message_sender_unavailable", 409, "Message sender is unavailable",
      );
      return { kind: "user", id: String(row.user_id),
        email: row.email == null ? null : String(row.email),
        displayName: row.display_name == null ? null : String(row.display_name),
        avatarUrl: row.avatar_url == null ? null : String(row.avatar_url),
        version: Number(row.version) };
    }
    // An Agent is the Instance of a registered Run, named by its Space registration.
    const row = (await transaction.query<QueryResultRow>({
      name: "message_sender_agent_identity_v3",
      text: `SELECT instance.instance_id,registration.display_name AS name,registration.harness AS runtime,
          binding.owner_user_id,jsonb_build_object('presetId',registration.harness,'identityKind','instance') AS metadata_json,
          registration.version,owner.email AS owner_email FROM data.instances instance
        JOIN data.run_agent_registrations binding ON binding.run_id=instance.run_id
        JOIN data.space_agent_registrations registration ON registration.space_id=binding.space_id
          AND registration.owner_user_id=binding.owner_user_id AND registration.machine_id=binding.machine_id
          AND registration.harness=binding.harness
        LEFT JOIN data.space_members owner ON owner.space_id=binding.space_id
          AND owner.user_id=binding.owner_user_id
        WHERE binding.space_id=$1 AND instance.instance_id=$2 LIMIT 1`,
      values: [spaceId, principal.id], maxRows: 1,
    }))[0];
    if (!row) throw new MessageAuthorityError(
      "message_sender_unavailable", 409, "Message sender is unavailable",
    );
    const metadata = row.metadata_json && typeof row.metadata_json === "object" &&
        !Array.isArray(row.metadata_json)
      ? row.metadata_json as Record<string, unknown> : {};
    return { kind: "agent", id: String(row.instance_id), name: String(row.name),
      runtime: String(row.runtime), ownerUserId: String(row.owner_user_id),
      ownerEmail: row.owner_email == null ? null : String(row.owner_email), metadata,
      version: Number(row.version) };
  }

  async senderIdentity(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    principal: MessagePrincipal;
  }): Promise<PostgresMessageSenderIdentity> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    return this.inSpace(requestId, "message.sender-identity", spaceId, async (transaction) => {
      await messageChannelCapability(transaction, { spaceId, channelId, principal },
        "message_active_command_preflight");
      return this.senderIdentityTransaction(transaction, spaceId, principal);
    });
  }

  async append(input: AppendPostgresMessage, dingtalkEffect?: DingTalkEffectAuthority): Promise<Record<string, unknown>> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    const commandId = bounded(input.commandId, "commandId");
    const messageId = bounded(input.messageId, "messageId");
    const sequence = positive(input.sequence, "sequence");
    const principal = { kind: input.principal.kind, id: bounded(input.principal.id, "principal.id") };
    const senderKind = input.senderKind;
    if (!["user", "agent", "app", "system"].includes(senderKind)) {
      throw new MessageAuthorityError("invalid_command", 400, "senderKind is invalid");
    }
    const senderId = bounded(input.senderId, "senderId");
    const messageKind = bounded(input.messageKind, "messageKind", 128);
    // A replay may repair launch scheduling but must never steer a live voice turn twice.
    const replayResult = (receipt: Record<string, unknown>) =>
      messageKind === CHANNEL_QUIET_MESSAGE_KIND && senderKind === "user"
        ? { ...receipt, reused: true } : receipt;
    const billableMessage = isBillableMessage(senderKind, messageKind);
    const sentAt = timestamp(input.sentAt, "sentAt");
    const requestDigest = digest(input.requestDigest, "requestDigest");
    const recordDigest = digest(input.prepared.recordDigest, "prepared.recordDigest");
    const agentSendFingerprint = input.agentSendFingerprint === undefined ? undefined
      : digest(input.agentSendFingerprint, "agentSendFingerprint");
    const finalId = input.finalReplyExecutionId;
    if (finalId !== undefined && (typeof finalId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u.test(finalId))) {
      throw new MessageAuthorityError("invalid_final_reply", 400, "Final reply requires a canonical execution UUID");
    }
    if (finalId !== undefined && (!input.runProof || principal.kind !== "agent" ||
        senderKind !== "agent" || senderId !== principal.id)) throw new MessageAuthorityError(
      "final_reply_requires_run", 403, "Final reply requires its authenticated Agent Run",
    );
    const bodyHash = digest(input.prepared.bodyHash, "prepared.bodyHash");
    const finalReply = finalId === undefined ? null : {
      executionId: finalId, runId: bounded(input.runProof!.runId, "runProof.runId"),
      instanceId: bounded(input.runProof!.instanceId, "runProof.instanceId"),
      ...(input.finalReplyVoiceAction ? { voiceAction: input.finalReplyVoiceAction } : {}),
      bodyHash,
    };
    const senderSnapshotDigest = digest(
      input.prepared.senderSnapshotDigest, "prepared.senderSnapshotDigest",
    );
    const attachmentViews = input.attachments ?? [];
    if (!Array.isArray(attachmentViews)) {
      throw new MessageAuthorityError("invalid_command", 400, "attachments are invalid");
    }
    const attachmentOwnerUserId = attachmentViews.length && input.attachmentOwnerUserId
      ? bounded(input.attachmentOwnerUserId, "attachmentOwnerUserId") : null;
    const attachmentRows = attachmentViews.map((attachment) => {
      const presentationResidual = Object.fromEntries(
        ["durationMs", "width", "height", "transcodingStatus"]
          .filter((key) => attachment[key] !== undefined)
          .map((key) => [key, attachment[key]]),
      );
      return {
        attachment_id: bounded(attachment.id, "attachment.id"),
        object_key: bounded(attachment.objectKey, "attachment.objectKey", 2_000),
        content_hash: digest(attachment.contentHash, "attachment.contentHash"),
        encoded_bytes: positive(attachment.size, "attachment.size"),
        mime_type: bounded(attachment.mimeType, "attachment.mimeType"),
        name: bounded(attachment.name, "attachment.name", 1_000),
        presentation_residual_json: Object.keys(presentationResidual).length > 0
          ? presentationResidual : null,
      };
    });
    const initialTargets = new Map<string, "mention" | "broadcast" | "reply">();
    for (const target of input.attentionTargets ?? []) {
      const subjectId = bounded(target.subjectId, "attentionTargets.subjectId");
      if (!/^(?:user|agent):.+$/u.test(subjectId) ||
          (target.kind !== "mention" && target.kind !== "broadcast")) {
        throw new MessageAuthorityError("invalid_attention_target", 400, "Attention target is invalid");
      }
      initialTargets.set(subjectId, target.kind);
    }
    if (initialTargets.size > MAX_ATTENTION_TARGETS) {
      throw new MessageAuthorityError("attention_target_limit_exceeded", 400, "Attention targets exceed 1000");
    }
    const { afterMessageId, underMessageId } = parsePlacementTargetIds(input, false);
    const placement = await this.placement(
      requestId, "message.append", spaceId, input.placement,
    );
    return retryTransactionBeforeCommit(this.database, {
      requestId, operation: "message.append",
      placement: { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
    }, async (transaction) => {
      // Every attempt rechecks authority and resolves its own reply/mention
      // recipients; abandoned work must not leak targets into the fresh snapshot.
      if (afterMessageId !== undefined || underMessageId !== undefined) {
        // All operations that need both locks take the move lock first.
        await lockChannelMoves(transaction, spaceId, channelId);
      }
      let targets = new Map(initialTargets);
      if (dingtalkEffect) {
        if (principal.kind!=="user" || senderKind!=="app" || senderId!=="dingtalk" || input.runProof ||
          input.finalReplyExecutionId || input.invocationSelections!==undefined || input.attachments?.length ||
          input.replyToMessageId || input.attentionTargets?.length || input.messageKind!=="xmatrix.message.text" || messageId!==commandId) {
          throw new MessageAuthorityError("invalid_command",400,"Invalid DingTalk effect message");
        }
        const source=await authorizeDingTalkEffect(transaction,dingtalkEffect,{ kind: "channel",id: channelId,channelId,spaceId,
          shardId: placement.shardId,effectId: commandId,authorityRootUserId: principal.id,bodyHash });
        if (input.attentionBody!==source.candidate.text) throw new MessageAuthorityError("invalid_command",400,"Invalid DingTalk effect body");
      }
      let authorizedPrincipal: MessagePrincipal;
      let origin: { channelId: string; runId: string; messageId?: string } | undefined;
      let replyOrigin: {
        channelId: string; messageId: string; ownerUserId: string; requesterInstanceId?: string;
      } | undefined;
      let runOwnerUserId: string | undefined;
      let sequenceReservation: {
        channel_id: string | null; sequence: string | number | null;
        state: "reserved" | "committed" | null; fact_digest: string | null;
      };
      if (!input.runProof) {
        const preflight = (await transaction.query<AppendPreflightRow>({
          name: "message_append_preflight_v5",
          text: `WITH message_input AS (
              SELECT $1::text AS space_id,$3::text AS channel_id,
                $4::text AS principal_kind,$5::text AS principal_id
            ), replay AS MATERIALIZED (
              SELECT command_kind,request_digest,result_json FROM data.idempotency_keys
              WHERE space_id=$1 AND idempotency_key=$2 LIMIT 1
            ), ${channelCapabilityCte({ capability: "message_append",
              inputCte: "message_input" })}, reservation AS (
              SELECT channel_id,sequence,state,fact_digest
              FROM data.message_sequence_reservations
              WHERE NOT EXISTS (SELECT 1 FROM replay) AND space_id=$1 AND command_id=$2 LIMIT 1
            ) SELECT
              (SELECT command_kind FROM replay) AS command_kind,
              (SELECT request_digest FROM replay) AS request_digest,
              (SELECT result_json FROM replay) AS result_json,
              (SELECT channel_id FROM authorized_channel) AS channel_id,
              (SELECT mode FROM authorized_channel) AS channel_mode,
              (SELECT metadata_json FROM authorized_channel) AS channel_metadata_json,
              (SELECT authorized FROM authorized_channel) AS channel_authorized,
              EXISTS (SELECT 1 FROM data.messages message
                WHERE NOT EXISTS (SELECT 1 FROM replay)
                  AND message.space_id=$1
                  AND (message.message_id=$6 OR
                    (message.channel_id=$3 AND message.timeline_sequence=$7))
                LIMIT 1) AS duplicate_exists,
              (SELECT channel_id FROM reservation) AS reservation_channel_id,
              (SELECT sequence FROM reservation) AS reservation_sequence,
              (SELECT state FROM reservation) AS reservation_state,
              (SELECT fact_digest FROM reservation) AS reservation_fact_digest`,
          values: [spaceId, commandId, channelId, principal.kind, principal.id,
            messageId, sequence], maxRows: 1,
        }))[0]!;
        if (preflight.command_kind !== null) {
          if (preflight.command_kind !== "message-append" ||
              preflight.request_digest !== requestDigest) {
            throw new MessageAuthorityError("idempotency_conflict", 409, "Command id was reused");
          }
          if (!preflight.result_json) throw new MessageAuthorityError(
            "idempotency_result_missing", 500, "Stored command result is unavailable",
          );
          if (dingtalkEffect) await finishDingTalkEffect(transaction,dingtalkEffect);
          return replayResult(preflight.result_json);
        }
        requireAuthorizedChannel(preflight.channel_authorized, messageCapabilityError);
        if (!preflight.channel_id || !preflight.channel_mode) throw new MessageAuthorityError(
          "postgres_fact_invalid", 500, "Authorized Channel facts are unavailable",
        );
        // Recheck after selection under the append lock, including recovery retries.
        if (messageId.startsWith(firstMessageSummonId("")) && !await messageAuthoredForActor(transaction, {
          spaceId, channelId, messageId, authorKind: senderKind, authorId: senderId, actorUserId: principal.id,
        })) throw new MessageAuthorityError("invocation_source_unavailable", 409, "The original request is no longer current");
        if (preflight.duplicate_exists) throw new MessageAuthorityError(
          "message_exists", 409, "Message already exists",
        );
        sequenceReservation = {
          channel_id: preflight.reservation_channel_id,
          sequence: preflight.reservation_sequence,
          state: preflight.reservation_state,
          fact_digest: preflight.reservation_fact_digest,
        };
        authorizedPrincipal = principal;
      } else {
        const proof = parseAgentRunProof(principal, input.runProof);
        // Unlocked discovery precedes the Channel lock so a waiting append never
        // holds a Run share lock ahead of a concurrent Channel stop (HUB-77).
        const probe = (await transaction.query<AppendAgentProbeRow>({
          name: "message_append_agent_probe_v1",
          text: `WITH replay AS MATERIALIZED (
              SELECT command_kind,request_digest,result_json FROM data.idempotency_keys
              WHERE space_id=$1 AND idempotency_key=$2 LIMIT 1
            ), run_probe AS (
              SELECT r.channel_id FROM data.runs r JOIN data.instances i ON i.run_id=r.run_id
              WHERE NOT EXISTS (SELECT 1 FROM replay) AND r.run_id=$3 AND i.instance_id=$4 LIMIT 1
            ) SELECT
              (SELECT command_kind FROM replay) AS command_kind,
              (SELECT request_digest FROM replay) AS request_digest,
              (SELECT result_json FROM replay) AS result_json,
              (SELECT channel_id FROM run_probe) AS run_channel_id`,
          values: [spaceId, commandId, proof.runId, proof.instanceId], maxRows: 1,
        }))[0];
        if (probe?.command_kind !== null && probe?.command_kind !== undefined) {
          if (probe.command_kind !== "message-append" || probe.request_digest !== requestDigest) {
            throw new MessageAuthorityError("idempotency_conflict", 409, "Command id was reused");
          }
          return probe.result_json!;
        }
        if (!probe?.run_channel_id) throw new MessageAuthorityError(
          "agent_run_forbidden", 403, "Message requires its exact active Agent Run", false, "run_missing",
        );
        await lockAgentRunChannels(transaction, probe.run_channel_id, channelId);
        const auth = (await transaction.query<AppendAgentAuthorizeRow>({
          name: "message_append_agent_authorize_v1",
          text: `WITH run_row AS MATERIALIZED (
              SELECT r.run_id,r.owner_user_id,r.channel_id,r.status AS run_status,
                r.metadata_json,i.status AS instance_status,i.channel_id AS instance_channel_id,
                i.channel_instance_id,i.presentation_json
              FROM data.runs r JOIN data.instances i ON i.run_id=r.run_id
              WHERE r.run_id=$3 AND i.instance_id=$4 LIMIT 1 FOR SHARE OF r,i
            ), binding AS MATERIALIZED (
              SELECT b.space_id,b.owner_user_id,b.machine_id,b.harness,b.actor_user_id,
                b.allocation_id,b.authorization_digest,b.grant_revision,b.grant_execution_revision,
                b.policy_revision,b.policy_execution_revision,b.requested_json
              FROM run_row rr
              JOIN data.run_agent_registrations b ON b.run_id=rr.run_id AND b.owner_user_id=rr.owner_user_id
              JOIN data.channels c ON c.channel_id=rr.channel_id AND c.space_id=b.space_id
              WHERE rr.channel_id=$5 LIMIT 1 FOR SHARE OF b
            ), members AS MATERIALIZED (
              SELECT m.user_id,m.role FROM data.space_members m
              WHERE EXISTS (SELECT 1 FROM binding)
                AND m.space_id=(SELECT space_id FROM binding)
                AND m.user_id IN ((SELECT owner_user_id FROM binding),(SELECT actor_user_id FROM binding))
              ORDER BY m.user_id FOR SHARE OF m
            ), access_row AS MATERIALIZED (
              SELECT a.grant_state,a.grant_revision,a.grant_execution_revision,a.grant_limits,
                a.policy_state,a.policy_revision,a.policy_execution_revision,a.policy_limits
              FROM binding b JOIN data.space_agent_registration_access a
                ON a.space_id=b.space_id AND a.owner_user_id=b.owner_user_id
                AND a.machine_id=b.machine_id AND a.harness=b.harness
              LIMIT 1 FOR SHARE OF a
            ), reservation AS (
              SELECT channel_id,sequence,state,fact_digest
              FROM data.message_sequence_reservations
              WHERE space_id=$1 AND command_id=$2 LIMIT 1
            ), origin_exec AS (
              SELECT source_message_id FROM data.agent_message_executions
              WHERE $5<>$6 AND run_id=$3 AND channel_id=$5 AND state IN ('accepted','running')
              ORDER BY source_sequence DESC LIMIT 1
            ) SELECT
              (SELECT row_to_json(rr) FROM run_row rr) AS run_json,
              (SELECT row_to_json(b) FROM binding b) AS binding_json,
              (SELECT COALESCE(jsonb_agg(jsonb_build_object('user_id',m.user_id,'role',m.role)),'[]'::jsonb) FROM members m) AS members_json,
              (SELECT row_to_json(a) FROM access_row a) AS access_json,
              EXISTS (SELECT 1 FROM binding b JOIN data.channels c ON c.space_id=b.space_id AND c.channel_id=$5
                WHERE ${channelCapabilityPredicate({ capability: "runtime_continue", channelAlias: "c",
                  principalKindSql: "'user'", principalIdSql: "b.actor_user_id" })}) AS actor_channel_authorized,
              EXISTS (SELECT 1 FROM data.channels c WHERE c.space_id=$1 AND c.channel_id=$6
                AND ${channelCapabilityPredicate({ capability: "message_append", channelAlias: "c",
                  principalKindSql: "'agent'", principalIdSql: "$4" })}) AS target_agent_authorized,
              EXISTS (SELECT 1 FROM run_row rr JOIN data.channels c ON c.space_id=$1 AND c.channel_id=$6
                WHERE ${channelCapabilityPredicate({ capability: "message_append", channelAlias: "c",
                  principalKindSql: "'user'", principalIdSql: "rr.owner_user_id" })}) AS target_owner_authorized,
              EXISTS (SELECT 1 FROM data.channels c WHERE c.space_id=$1 AND c.channel_id=$5
                AND ${channelCapabilityPredicate({ capability: "message_active_command", channelAlias: "c",
                  principalKindSql: "'agent'", principalIdSql: "$4" })}) AS source_agent_authorized,
              EXISTS (SELECT 1 FROM run_row rr JOIN data.channels c ON c.space_id=$1 AND c.channel_id=$5
                WHERE ${channelCapabilityPredicate({ capability: "message_active_command", channelAlias: "c",
                  principalKindSql: "'user'", principalIdSql: "rr.owner_user_id" })}) AS source_owner_authorized,
              EXISTS (SELECT 1 FROM data.messages message
                WHERE message.space_id=$1 AND (message.message_id=$7 OR
                  (message.channel_id=$6 AND message.timeline_sequence=$8)) LIMIT 1) AS duplicate_exists,
              (SELECT channel_id FROM reservation) AS reservation_channel_id,
              (SELECT sequence FROM reservation) AS reservation_sequence,
              (SELECT state FROM reservation) AS reservation_state,
              (SELECT fact_digest FROM reservation) AS reservation_fact_digest,
              (SELECT source_message_id FROM origin_exec) AS origin_message_id`,
          values: [spaceId, commandId, proof.runId, proof.instanceId, probe.run_channel_id,
            channelId, messageId, sequence], maxRows: 1,
        }))[0];
        const run = auth?.run_json;
        if (run?.channel_id !== probe.run_channel_id) throw new MessageAuthorityError(
          "agent_run_forbidden", 403, "Agent Run Channel changed", false, "channel_changed",
        );
        const metadata = run.metadata_json ?? {};
        const forbiddenReason = agentRunForbiddenReason({
          run: { runStatus: run.run_status, channelId: run.channel_id,
            instanceChannelId: run.instance_channel_id, metadata },
          agentId: principal.id, proof,
        });
        if (forbiddenReason) {
          throw new MessageAuthorityError(
            "agent_run_forbidden", 403, "Message requires its exact active Agent Run", false, forbiddenReason,
          );
        }
        const binding = auth?.binding_json;
        if (!binding) throw new MessageAuthorityError(
          "registration_run_admission_missing", 403, "Registration no longer authorizes this Run",
        );
        if (!auth.actor_channel_authorized) throw new MessageAuthorityError(
          "channel_not_found", 404, "Registration no longer authorizes this Run",
        );
        if (!auth.access_json) throw new MessageAuthorityError(
          "registration_not_granted", 403, "Registration no longer authorizes this Run",
        );
        const key = {
          spaceId: String(binding.space_id), ownerUserId: String(binding.owner_user_id),
          machineId: String(binding.machine_id), harness: String(binding.harness),
        };
        const actorUserId = String(binding.actor_user_id);
        const members = Array.isArray(auth.members_json) ? auth.members_json : [];
        const decision = validateRegistrationAdmission({
          key, ...registrationAccess(auth.access_json),
          ownerIsMember: members.some((member) => member.user_id === key.ownerUserId),
          callerMayLaunch: members.some((member) => member.user_id === actorUserId &&
            (["owner", "admin", "member"].includes(String(member.role)) ||
              (member.role === "participant" && actorUserId === key.ownerUserId))),
          requested: registrationResourcesWithinOwnerScope(parseRegistrationResourceLimits(binding.requested_json)),
          phase: run.run_status === "starting" ? "admission" : "continuation",
          fence: {
            key,
            grantRevision: Number(binding.grant_revision),
            grantExecutionRevision: Number(binding.grant_execution_revision),
            policyRevision: Number(binding.policy_revision),
            policyExecutionRevision: Number(binding.policy_execution_revision),
          },
        });
        if (!decision.allowed) throw new MessageAuthorityError(
          `registration_${decision.reason}`, 403, "Registration no longer authorizes this Run",
        );
        const channelInstanceId = Number(run.channel_instance_id);
        if (!Number.isSafeInteger(channelInstanceId) || channelInstanceId < 1) {
          throw new MessageAuthorityError(
            "agent_run_identity_invalid", 503, "Agent Run Instance identity is unavailable", true,
          );
        }
        if (run.channel_id !== channelId) {
          if (key.spaceId !== spaceId) {
            throw new MessageAuthorityError("agent_run_forbidden", 403, "agent_run_forbidden", false, "cross_space");
          }
          if (metadata.executionCancellation !== undefined) {
            throw new MessageAuthorityError("agent_run_forbidden", 403, "agent_run_forbidden", false, "execution_cancelled");
          }
          if (!auth.source_agent_authorized || !auth.source_owner_authorized ||
              !auth.target_agent_authorized || !auth.target_owner_authorized) {
            throw new MessageAuthorityError("channel_not_found", 404, "channel_not_found");
          }
          origin = {
            channelId: run.channel_id, runId: proof.runId,
            ...(auth.origin_message_id ? { messageId: auth.origin_message_id } : {}),
          };
        }
        requireAuthorizedChannel(auth.target_agent_authorized, messageCapabilityError);
        if (auth.duplicate_exists) throw new MessageAuthorityError(
          "message_exists", 409, "Message already exists",
        );
        sequenceReservation = {
          channel_id: auth.reservation_channel_id,
          sequence: auth.reservation_sequence,
          state: auth.reservation_state,
          fact_digest: auth.reservation_fact_digest,
        };
        authorizedPrincipal = principal;
        runOwnerUserId = bounded(run.owner_user_id, "run.ownerUserId");
      }
      if (!sequenceReservation.channel_id || sequenceReservation.channel_id !== channelId ||
          Number(sequenceReservation.sequence) !== sequence ||
          (sequenceReservation.state === "committed" &&
            sequenceReservation.fact_digest !== recordDigest)) {
        throw new MessageAuthorityError(
          "message_sequence_reservation_invalid", 409,
          "Message sequence reservation is unavailable",
        );
      }
      let agentTargets: Awaited<ReturnType<typeof resolveMessageAgentTargets>> = [];
      if (input.invocationSelections !== undefined && (senderKind !== "user" || senderId !== authorizedPrincipal.id)) {
        throw new MessageAuthorityError("invocation_selection_forbidden", 403,
          "Agent invocation selections require the authenticated Human author");
      }
      const invocationSelections = input.invocationSelections === undefined ? undefined :
        await authorizeMessageInvocationSelections(transaction, { spaceId, channelId,
          principal: authorizedPrincipal, body: input.attentionBody ?? "", bodyHash,
          revision: 1, selections: input.invocationSelections });
      const preAuthorizedTargets = new Set<string>();
      if (input.attentionBody !== undefined) {
        if (typeof input.attentionBody !== "string") throw new MessageAuthorityError(
          "invalid_command", 400, "attentionBody is invalid",
        );
        const attentionBody = invocationSelections
          ? bodyWithoutInvocationSelections(input.attentionBody, invocationSelections) : input.attentionBody;
        targets = await atomicAttentionTargets(transaction, {
          spaceId, channelId, body: attentionBody,
          senderSubjectId: `${senderKind}:${senderId}`,
        });
        for (const subjectId of targets.keys()) preAuthorizedTargets.add(subjectId);
        agentTargets = await resolveMessageAgentTargets(transaction, { spaceId, channelId, messageId, body: attentionBody });
        if (!agentTargets) throw new MessageAuthorityError("invocation_target_limit_exceeded", 400,
          "Existing-instance addresses exceed the message count or storage bound");
      }
      if (input.replyToMessageId) {
        const replyToMessageId = bounded(input.replyToMessageId, "replyToMessageId");
        const replied = await transaction.query<QueryResultRow & {
          author_kind: string; author_id: string; origin_channel_id: string | null;
          origin_owner_user_id: string | null; origin_instance_id: string | null;
        }>({
          name: "message_append_reply_target_v3",
          text: `SELECT m.author_kind, m.author_id, m.origin_channel_id,
              r.owner_user_id AS origin_owner_user_id,
              -- A Run id is its Instance id plus "#<k>" (0084), so a reborn
              -- Instance still owns the links its earlier Runs wrote.
              NULLIF(split_part(m.origin_run_id, '#', 1), m.origin_run_id) AS origin_instance_id
            FROM data.messages m
            LEFT JOIN data.runs r ON r.run_id = m.origin_run_id
            WHERE m.space_id = $1 AND m.channel_id = $2 AND m.message_id = $3
              AND m.deleted_at IS NULL LIMIT 1`,
          values: [spaceId, channelId, replyToMessageId], maxRows: 1,
        });
        const repliedAuthorKind = replied[0]?.author_kind;
        if (!replied[0] || (repliedAuthorKind !== "user" && repliedAuthorKind !== "agent" &&
            repliedAuthorKind !== "app" && repliedAuthorKind !== "system")) {
          throw new MessageAuthorityError("invalid_reply_target", 400, "Reply target is unavailable");
        }
        // A reply to a link lands back in the Channel the link came from.
        if (replied[0].origin_channel_id && replied[0].origin_owner_user_id &&
            replied[0].origin_channel_id !== channelId) {
          replyOrigin = { channelId: replied[0].origin_channel_id, messageId: replyToMessageId,
            ownerUserId: replied[0].origin_owner_user_id,
            // The Instance that asked: only it takes the answer as work there.
            ...(replied[0].origin_instance_id
              ? { requesterInstanceId: replied[0].origin_instance_id } : {}) };
        }
        if (repliedAuthorKind === "user" || repliedAuthorKind === "agent") {
          const replySubjectId = `${repliedAuthorKind}:${replied[0].author_id}`;
          if (replySubjectId !== `${senderKind}:${senderId}` && !targets.has(replySubjectId)) {
            targets.set(replySubjectId, "reply");
          }
        }
      }
      const waitsOn = new Set((input.waitsOnUserIds ?? []).map((userId) =>
        `user:${bounded(userId, "waitsOnUserIds")}`));
      for (const subjectId of waitsOn) targets.set(subjectId, "mention");
      if (targets.size > MAX_ATTENTION_TARGETS) {
        throw new MessageAuthorityError(
          "attention_target_limit_exceeded", 400, "Attention targets exceed 1000",
        );
      }
      const uncheckedSubjectIds = [...targets.keys()].filter((subjectId) => !preAuthorizedTargets.has(subjectId));
      if (uncheckedSubjectIds.length > 0) {
        const valid = await transaction.query<QueryResultRow & { subject_id: string }>({
          name: "message_attention_authorize_v3",
          text: `SELECT requested.subject_id FROM data.channels c
            CROSS JOIN unnest($3::text[]) AS requested(subject_id)
            WHERE c.space_id = $1 AND c.channel_id = $2
              AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c",
                principalKindSql: "split_part(requested.subject_id, ':', 1)",
                principalIdSql: "substr(requested.subject_id, CASE WHEN split_part(requested.subject_id, ':', 1)='user' THEN 6 ELSE 7 END)" })}`,
          values: [spaceId, channelId, uncheckedSubjectIds], maxRows: uncheckedSubjectIds.length,
        });
        if (new Set(valid.map((row) => row.subject_id)).size !== uncheckedSubjectIds.length) {
          throw new MessageAuthorityError(
            "invalid_attention_target", 400, "Attention target cannot read this Channel",
          );
        }
      }
      // A stop command (`/stop all`, `@codex:1:stop`) stops its Runs in the
      // transaction that makes it visible; the Hub only delivers the host stops
      // afterwards. A Human stops as themself; an Agent stops as its Run's owner,
      // the same authority the Hub's stop delivery uses. The Run locks come
      // before this append's first write: an Agent append holds its Run share
      // lock while it writes the same Channel counter.
      const stopActorUserId = senderKind === "user" && !input.runProof && authorizedPrincipal.kind === "user" &&
          senderId === authorizedPrincipal.id
        ? authorizedPrincipal.id
        : senderKind === "agent" ? runOwnerUserId : undefined;
      const stopScope = stopActorUserId && typeof input.attentionBody === "string"
        ? await channelStopScope(transaction, { spaceId, channelId, messageId, body: input.attentionBody })
        : undefined;
      if (stopScope && stopActorUserId) {
        await fenceChannelRunsForStop(transaction, { spaceId, channelId, scope: stopScope,
          actorUserId: stopActorUserId, sourceMessageId: messageId, at: sentAt });
      }
      // The launch request is kept only on a message that summons someone, so a
      // plain message never looks addressed (message-asks RECEIVER_SQL).
      const launch = input.launch === true && (invocationSelections !== undefined ||
        messageSummons(input.attentionBody ?? ""));
      const agentInvocationTargetsJson = agentTargets.length || invocationSelections || launch
        ? JSON.stringify({
            entityVersion: 1, bodyHash, targets: agentTargets,
            ...(invocationSelections ? { selections: invocationSelections } : {}),
            ...(launch ? { launch: true } : {}),
          })
        : null;
      // Only a message someone wrote speaks for its sender. A card or notice the Hub writes
      // under a person's identity, or an Agent's activity entry, answers nothing and moves nobody on.
      const spoke = messageIsSpeech(senderKind, messageKind);
      const attentionEntries = [...targets].map(([subjectId, kind]) => ({
        subject_id: subjectId, kind, ...(waitsOn.has(subjectId) ? { waits: true } : {}),
      }));
      let storedPosition: string | null = null;
      let storedParentMessageId: string | null = null;
      if (afterMessageId !== undefined || underMessageId !== undefined) {
        const mode = underMessageId !== undefined ? "under" : "after";
        const targetId = (underMessageId ?? afterMessageId)!;
        const anchor = await resolveBlockPlacement(transaction, {
          spaceId, channelId, mode, targetId,
        });
        storedParentMessageId = anchor.resolvedParentId;
        // Leave `position` NULL when inserting at the channel tail so COALESCE(position, lpad(seq, 19, '0'))
        // remains the single canonical representation for tail-appended blocks.
        if (anchor.hi !== null) {
          storedPosition = allocateBlockPosition(anchor.lo, anchor.hi, {
            spaceId, channelId, messageId, targetId, mode,
          });
        }
      }
      // timeline_sequence is scoped to one Channel, while search_rank_sequence is
      // unique across every message in a Space. Deriving the latter from the
      // former makes the first (or second) message in every new Channel collide.
      // The database sequence is shared with the other PostgreSQL authority
      // writers and gives each inserted message its own stable ordering key.
      // A preflight that waited on a concurrent writer keeps its old statement
      // snapshot. The insert itself must arbitrate the durable message identity.
      const committedFacts = (await transaction.query<AppendCommittedFactsRow>({
        name: "message_append_commit_facts_v6",
        text: `WITH search_rank AS MATERIALIZED (
            SELECT 'pg:'||lpad(nextval('data.search_rank_sequence_v1')::text,20,'0') AS value
          ), message_row AS MATERIALIZED (
            INSERT INTO data.messages
              (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,
               author_id,message_kind,content_hash,payload_kind,payload_ref,archive_source_json,
               reactions_json,annotations_json,attachments_json,sent_at,edited_at,recalled_at,
               deleted_at,updated_at,search_rank_sequence,codec_id,payload_schema_version,
               field_presence_base64,payload_bundle_base64,legacy_body,body_hash,
               sender_snapshot_digest,record_digest,record_encoded_bytes,source_family_sequence,
               created_at,invocation_input_version,agent_final_reply_json,
               origin_channel_id,origin_message_id,origin_run_id,preview_json,
               agent_invocation_targets_json,position,parent_message_id)
            SELECT $1,$2,$3,$4,1,$5,$6,$7,$8,'hot-inline',$3,NULL,'[]','[]',$9::jsonb,
              $10,NULL,NULL,NULL,$10,search_rank.value,$11,$12,$13,$14,NULL,$8,$15,$16,$17,
              NULL,$10,1,$21::jsonb,$22,$23,$24,$25::jsonb,$26::jsonb,$33::text,$34::text FROM search_rank
            ON CONFLICT (space_id,message_id) DO NOTHING
            RETURNING message_id,channel_id
          ), mutation_row AS (
            INSERT INTO data.message_mutations
              (space_id,channel_id,message_id,entity_version,mutation_kind,mutation_json,
               actor_kind,actor_id,occurred_at)
            SELECT $1,$2,message_row.message_id,1,'create',$18::jsonb,$19,$20,$10
            FROM message_row RETURNING message_id
          ), counter_row AS (
            INSERT INTO data.channel_content_counters
              (space_id,channel_id,content_revision,updated_at)
            SELECT $1,$2,0,$10 FROM message_row
            ON CONFLICT (space_id,channel_id) DO UPDATE SET updated_at=EXCLUDED.updated_at
            RETURNING content_revision
          ), attachment_rows AS (
            INSERT INTO data.message_attachment_refs
              (space_id,attachment_id,message_id,channel_id,owner_user_id,object_key,
               content_hash,encoded_bytes,mime_type,name,presentation_residual_json,
               version,created_at,updated_at)
            SELECT $1,row.attachment_id,$3,$2,$27::text,row.object_key,row.content_hash,
              row.encoded_bytes,row.mime_type,row.name,row.presentation_residual_json,1,$10,$10
            FROM message_row CROSS JOIN jsonb_to_recordset($28::jsonb) AS row(
              attachment_id text,object_key text,content_hash text,encoded_bytes bigint,
              mime_type text,name text,presentation_residual_json jsonb)
          ), attention_inserted AS (
            INSERT INTO data.message_attention
              (space_id,subject_id,channel_id,message_id,kind,timeline_sequence,created_at,awaiting_response)
            SELECT $1,incoming.subject_id,$2,$3,incoming.kind,$4,$10,
              CASE WHEN (incoming.waits OR $30::boolean) AND incoming.kind='mention' THEN TRUE END
            FROM message_row CROSS JOIN jsonb_to_recordset($29::jsonb) AS incoming(
              subject_id text,kind text,waits boolean)
            ON CONFLICT DO NOTHING RETURNING subject_id
          ), attention_cleared AS (
            UPDATE data.message_attention a SET awaiting_response=FALSE
            WHERE $31::boolean AND EXISTS (SELECT 1 FROM message_row)
              AND a.space_id=$1 AND a.channel_id=$2 AND a.awaiting_response
              AND ((a.subject_id=$32 AND a.message_id<>$3) OR EXISTS (
                SELECT 1 FROM data.messages m
                WHERE m.space_id=a.space_id AND m.channel_id=a.channel_id AND m.message_id=a.message_id
                  AND m.author_kind=$5 AND m.author_id=$6
                  AND EXISTS (SELECT 1 FROM data.messages other
                    WHERE other.space_id=a.space_id AND other.channel_id=a.channel_id
                      AND other.timeline_sequence>a.timeline_sequence AND other.timeline_sequence<$4
                      AND other.deleted_at IS NULL AND ${messageSpeechSql("other")}
                      AND NOT (other.author_kind=$5 AND other.author_id=$6))))
            RETURNING a.subject_id
          ), attention_revised AS (
            SELECT DISTINCT subject_id FROM (
              SELECT subject_id FROM attention_inserted
              UNION ALL SELECT subject_id FROM attention_cleared
            ) subjects
          ), attention_revisions AS (
            INSERT INTO data.message_attention_revisions
              (space_id,subject_id,channel_id,revision,updated_at)
            SELECT $1,subject_id,$2,1,$10 FROM attention_revised
            ON CONFLICT (space_id,subject_id,channel_id) DO UPDATE SET
              revision=data.message_attention_revisions.revision+1,
              updated_at=EXCLUDED.updated_at
          ) SELECT search_rank.value AS search_rank,counter_row.content_revision,
              message_row.channel_id
            FROM search_rank CROSS JOIN counter_row CROSS JOIN message_row`,
        values: [spaceId, channelId, messageId, sequence, senderKind, senderId, messageKind,
          bodyHash, JSON.stringify(attachmentViews), sentAt, input.prepared.codecId,
          positive(input.prepared.payloadSchemaVersion, "prepared.payloadSchemaVersion"),
          bounded(input.prepared.fieldPresenceBase64, "prepared.fieldPresenceBase64", 500_000),
          bounded(input.prepared.payloadBundleBase64, "prepared.payloadBundleBase64", 2_000_000),
          senderSnapshotDigest, recordDigest,
          positive(input.prepared.recordEncodedBytes, "prepared.recordEncodedBytes"),
          JSON.stringify({ recordDigest, sequence }), authorizedPrincipal.kind,
          authorizedPrincipal.id, finalReply === null ? null : JSON.stringify(finalReply),
          origin?.channelId ?? null, origin?.messageId ?? null, origin?.runId ?? null,
          storedMessagePreview(input.prepared.preview), agentInvocationTargetsJson,
          attachmentOwnerUserId, JSON.stringify(attachmentRows), JSON.stringify(attentionEntries),
          input.awaitsResponse === true, spoke, `${senderKind}:${senderId}`,
          storedPosition, storedParentMessageId],
        maxRows: 1,
      }))[0];
      if (!committedFacts?.channel_id) throw new MessageAuthorityError(
        "message_exists", 409, "Message already exists",
      );
      const searchRank = bounded(committedFacts.search_rank, "searchRank");
      const hasUserAttention = [...targets.entries()].some(([subjectId, kind]) =>
        subjectId.startsWith("user:") && (kind === "mention" || kind === "reply" || kind === "broadcast"));
      if (input.certifyMessageAsk === true && senderKind === "user" && messageKind === "xmatrix.message.text" &&
          authorizedPrincipal.kind === "user" && authorizedPrincipal.id === senderId &&
          typeof input.attentionBody === "string" && agentInvocationTargetsJson === null && !hasUserAttention &&
          (Boolean(input.attentionBody.trim()) || attachmentViews.length > 0)) {
        await recordMessageAskAtAppend(transaction, { spaceId, channelId, messageId, actorUserId: senderId, body: input.attentionBody });
      }
      await syncChannelDocumentBlockInTx(transaction, {
        spaceId,
        channelId,
        blockId: messageId,
        position: storedPosition ?? defaultMessagePosition(sequence),
        legacySequence: sequence,
        blockKind: messageKind === "xmatrix.message.text" ? "prose" : messageKind,
        // Older repository callers supplied only the attention text.
        body: input.prepared.document?.body ?? input.attentionBody ?? "",
        metadata: input.prepared.document?.metadata,
        entityVersion: 1,
        authorKind: senderKind as "user" | "agent" | "app" | "system",
        authorId: senderId,
        attachments: attachmentViews as Record<string, unknown>[],
        archivedAt: null,
        now: sentAt,
      });
      await syncChannelDocumentHeadInTx(transaction, {
        spaceId,
        channelId,
        contentRevision: Number(committedFacts.content_revision),
        now: sentAt,
      });
      const result = {
        messageId, channelId, spaceId, sequence,
        position: storedPosition ?? defaultMessagePosition(sequence),
        ...(storedParentMessageId ? { parentMessageId: storedParentMessageId } : {}),
        entityVersion: 1,
        ...(agentSendFingerprint ? { agentSendFingerprint } : {}),
        contentHash: bodyHash, bodyHash, recordDigest, senderSnapshotDigest,
        senderSnapshot: input.senderSnapshot, codecId: input.prepared.codecId,
        messageKind, payloadSchemaVersion: input.prepared.payloadSchemaVersion,
        payloadKind: "hot-inline", searchRankSeq: searchRank, changeSeq: sequence,
        committedAt: sentAt, visibilityScopeId: `postgres:${spaceId}:${channelId}`,
        contentRevision: Number(committedFacts.content_revision),
        attentionTargetCount: targets.size,
        ...(attachmentViews.length ? { attachments: attachmentViews } : {}),
        ...(replyOrigin ? { replyOrigin: { ...replyOrigin, replier: replierPresentation(input.senderSnapshot) } } : {}),
      };
      const expiresAt = new Date(Date.parse(sentAt) + IDEMPOTENCY_TTL_MS).toISOString();
      // Billing admission and the durable publish receipt share the final SQL
      // statement, so a metered counter is never locked across another round trip.
      const billing = this.billing.message;
      const billed = billedAuthor(senderKind, senderId, input.senderSnapshot, runOwnerUserId);
      const admission = (await transaction.query<MessagePublishRow>({
        name: `message_append_publish_${this.billing.id}_v4`,
        text: `WITH ${billing.ctes}, accepted AS MATERIALIZED (
            SELECT admission.*,$5::jsonb AS result_json FROM admission
            WHERE NOT $10 OR (${billing.accepts})
          ), activity_row AS (
            UPDATE data.channels SET
              activity_at=CASE WHEN ($5::jsonb->>'messageKind')='${CHANNEL_QUIET_MESSAGE_KIND}' THEN activity_at ELSE GREATEST(COALESCE(activity_at,updated_at),$6::timestamptz) END
            WHERE space_id=$2 AND channel_id=$11
              AND EXISTS (SELECT 1 FROM accepted)
            RETURNING channel_id
          ), outbox_row AS (
            INSERT INTO data.outbox
              (outbox_id,space_id,topic,aggregate_kind,aggregate_id,aggregate_sequence,
               payload_json,status,attempts,available_at,lease_until,created_at,updated_at)
            SELECT $1,$2,'message','message',$3,1,accepted.result_json,
              'pending',0,$6,NULL,$6,$6 FROM accepted CROSS JOIN activity_row
            RETURNING outbox_id,payload_json
          ), receipt AS (
            INSERT INTO data.idempotency_keys
            (space_id,idempotency_key,command_kind,request_digest,result_json,
             commit_sequence,created_at,expires_at)
            SELECT $2,$7,'message-append',$8,outbox_row.payload_json,$4,$6,$9 FROM outbox_row
            RETURNING result_json
          -- The Channel's sequence row is locked before this command's
          -- reservation, the order a reservation takes them in: a concurrent
          -- reserve holds the sequence row while it checks for this command's
          -- reservation, so the reverse order deadlocks the two.
          ), sequence_confirm AS (
            UPDATE data.channel_message_sequences SET
              confirmed_sequence=GREATEST(confirmed_sequence,$4),updated_at=$6
            WHERE space_id=$2 AND channel_id=$11
              AND EXISTS (SELECT 1 FROM receipt)
            RETURNING channel_id
          ), reservation_commit AS (
            UPDATE data.message_sequence_reservations SET
              state='committed',fact_digest=$12,
              updated_at=GREATEST(updated_at,$6::timestamptz)
            WHERE space_id=$2 AND command_id=$7 AND channel_id=$11 AND sequence=$4
              AND (fact_digest IS NULL OR fact_digest=$12)
              AND EXISTS (SELECT 1 FROM sequence_confirm)
            RETURNING channel_id
          ) SELECT admission.*,(SELECT result_json FROM receipt) AS result_json,
              (SELECT channel_id FROM activity_row) AS channel_id,
              EXISTS (SELECT 1 FROM accepted) AS accepted,
              EXISTS (SELECT 1 FROM reservation_commit) AS sequence_confirmed,
              $13::text AS author_kind,$14::boolean AS credits_waived,
              $15::text AS billed_owner_user_id,$16::text AS billed_author_name FROM admission`,
        values: [`message:${spaceId}:${messageId}:1`, spaceId, messageId, sequence,
          JSON.stringify(result), sentAt, commandId, requestDigest, expiresAt,
          billableMessage, channelId, recordDigest, senderKind,
          input.creditsWaived === true, billed.ownerUserId, billed.name],
        maxRows: 1,
      }))[0];
      if (admission?.accepted && !admission.channel_id) throw new MessageAuthorityError(
        "channel_not_found", 404, "Channel not found",
      );
      if (admission?.accepted && !admission.sequence_confirmed) throw new MessageAuthorityError(
        "message_sequence_confirmation_failed", 500,
        "Message sequence confirmation failed",
      );
      if (dingtalkEffect) await finishDingTalkEffect(transaction,dingtalkEffect);
      const published = publishedResult(admission, this.billing, {
        billable: billableMessage, now: sentAt,
      });
      // Who the message reaches, read in its own transaction: it is delivered
      // the moment it commits, never after a second read. Not part of the
      // stored receipt; a replay reads it again (liveDeliveryRouting).
      const liveRouting = await messageLiveRouting(transaction, spaceId, channelId,
        [...targets].filter(([subjectId]) => subjectId.startsWith("user:")).sort(([left], [right]) =>
          left < right ? -1 : left > right ? 1 : 0).map(([subject_id, kind]) => ({ subject_id, kind })),
        principal.kind === "user" ? principal.id : undefined);
      return { ...published, liveRouting };
    }).catch(async (error: unknown) => {
      if (!(error instanceof MessageAuthorityError) || error.code !== "message_exists") throw error;
      // A competing append can commit while preflight waits for the Channel lock.
      // Its receipt is invisible to that snapshot. Roll back all losing writes
      // before checking the exact command and digest in a fresh transaction.
      const receipt = await this.reconcileAppend({ requestId, spaceId, commandId, requestDigest },
        dingtalkEffect ? { authority: dingtalkEffect, bodyHash } : undefined);
      if (!receipt) throw error;
      return replayResult(receipt);
    });
  }

  async reconcileAppend(input: {
    requestId: string;
    commandId: string;
    requestDigest: string;
    spaceId: string;
  }, dingtalkEffect?: { authority: DingTalkEffectAuthority; bodyHash: string }): Promise<Record<string, unknown> | null> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const commandId = bounded(input.commandId, "commandId");
    const requestDigest = digest(input.requestDigest, "requestDigest");
    const spaceId = bounded(input.spaceId, "spaceId");
    const placement=await this.placement(requestId,"message.reconcile-append",spaceId);
    return retryTransactionBeforeCommit(this.database,{ requestId,operation: "message.reconcile-append",placement: {
      spaceId,shardId: placement.shardId,placementEpoch: placement.placementEpoch } }, async transaction => {
      if (dingtalkEffect) await authorizeDingTalkEffect(transaction,dingtalkEffect.authority,{
        kind: "channel",id: dingtalkEffect.authority.destination.id,channelId: dingtalkEffect.authority.destination.channelId,
        spaceId,shardId: placement.shardId,effectId: commandId,
        authorityRootUserId: dingtalkEffect.authority.destination.authorityRootUserId,bodyHash: dingtalkEffect.bodyHash });
      const replay = await mutationReplay(transaction, {
        spaceId, commandId, commandKind: "message-append", requestDigest,
      }, "message_append_reconcile_v1");
      if (replay && dingtalkEffect) await finishDingTalkEffect(transaction,dingtalkEffect.authority);
      return replay;
    });
  }

  /** This reads commit evidence only. It never renews a Run or retries an append. */
  async httpAppendReceipt(input: {
    requestId: string; spaceId: string; channelId: string; messageId: string;
    principal: MessagePrincipal; runProof?: AppendPostgresMessage["runProof"];
    expectedBodyHash?: string;
  }): Promise<MessageCommitReceipt> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    // HTTP command ids have a 200-byte limit; reject rather than truncate a
    // caller's receipt selector into a different command identity.
    const messageId = bounded(input.messageId, "messageId", 160);
    const expectedBodyHash = input.expectedBodyHash === undefined ? undefined
      : digest(input.expectedBodyHash, "expectedBodyHash");
    if (principal.kind !== "user" && principal.kind !== "agent") throw new MessageAuthorityError(
      "forbidden", 403, "Message receipts require a Human or Agent principal");
    if (principal.kind === "agent" && !input.runProof) throw new MessageAuthorityError(
      "agent_run_forbidden", 403, "An Agent receipt requires its exact active Run", false, "proof_missing");
    return this.retryInSpace(requestId, "message.http-append-receipt", spaceId, async (tx) => {
      const effective = await effectiveAppendPrincipal(tx, { spaceId, channelId, principal, runProof: input.runProof },
        "message_active_command_preflight");
      await messageChannelCapability(tx, { spaceId, channelId, principal: effective.principal },
        "message_content_read");
      const row = (await tx.query<QueryResultRow>({ name: "message_http_append_receipt_v1", text: `SELECT
          (SELECT result_json FROM data.idempotency_keys WHERE space_id=$1 AND idempotency_key=$2
            AND command_kind='message-append' AND expires_at>clock_timestamp()) AS receipt,
          (SELECT jsonb_build_object('bodyHash',body_hash,'sequence',timeline_sequence,
              'senderKind',author_kind,'senderId',author_id)
            FROM data.messages WHERE space_id=$1 AND channel_id=$3 AND message_id=$4
              AND entity_version=1 AND deleted_at IS NULL AND recalled_at IS NULL) AS publication,
          EXISTS (SELECT 1 FROM data.messages WHERE space_id=$1 AND channel_id=$3 AND message_id=$4) AS message_exists`,
        values: [spaceId, `product:append-message:${messageId}`, channelId, messageId], maxRows: 1 }))[0];
      if (!row) throw new MessageAuthorityError("receipt_unavailable", 503, "Message receipt could not be read", true);
      const base = { schemaVersion: 1 as const, channelId, messageId, observedAt: new Date().toISOString() };
      const raw = row?.receipt;
      if (raw === null || raw === undefined) return {
        ...base, status: row.message_exists === true ? "receipt_unavailable" : "not_found" };
      if (typeof raw !== "object" || Array.isArray(raw) || !row.publication ||
          typeof row.publication !== "object" || Array.isArray(row.publication)) {
        return { ...base, status: "receipt_unavailable" };
      }
      const receipt = raw as Record<string, unknown>;
      const publication = row.publication as Record<string, unknown>;
      const sender = receipt.senderSnapshot && typeof receipt.senderSnapshot === "object" && !Array.isArray(receipt.senderSnapshot)
        ? receipt.senderSnapshot as Record<string, unknown> : {};
      const senderId = sender.kind === "agent" ? sender.agentId ?? sender.identityId : sender.userId;
      if (receipt.channelId !== channelId || receipt.messageId !== messageId ||
          receipt.spaceId !== spaceId || (input.runProof && (sender.kind !== "agent" ||
            senderId !== principal.id || sender.instanceId !== input.runProof.instanceId))) {
        return { ...base, status: "receipt_unavailable" };
      }
      if ((sender.kind !== "user" && sender.kind !== "agent") || typeof senderId !== "string" || !senderId ||
          typeof receipt.bodyHash !== "string" || !/^[0-9a-f]{64}$/u.test(receipt.bodyHash) ||
          !Number.isSafeInteger(receipt.sequence) || Number(receipt.sequence) < 1 ||
          publication.bodyHash !== receipt.bodyHash || Number(publication.sequence) !== receipt.sequence ||
          publication.senderKind !== sender.kind || publication.senderId !== senderId) {
        return { ...base, status: "receipt_unavailable" };
      }
      if (expectedBodyHash !== undefined && expectedBodyHash !== receipt.bodyHash) throw new MessageAuthorityError(
        "idempotency_conflict", 409, "This message id was committed with different content");
      return { ...base, status: "committed", sequence: Number(receipt.sequence), bodyHash: receipt.bodyHash,
        ...(typeof receipt.agentSendFingerprint === "string" && /^[0-9a-f]{64}$/u.test(receipt.agentSendFingerprint)
          ? { agentSendFingerprint: receipt.agentSendFingerprint } : {}),
        sender: { kind: sender.kind, id: senderId,
          ...(typeof sender.instanceId === "string" ? { instanceId: sender.instanceId } : {}) } };
    });
  }

  /** A committed identity stays written even after recall, deletion or replay expiry. */
  async exists(input: {
    requestId: string; spaceId: string; channelId: string; messageId: string; principal: MessagePrincipal;
  }): Promise<boolean> {
    const { requestId, spaceId, channelId, messageId, principal } = messageIdentity(input);
    return this.inSpace(requestId, "message.exists", spaceId, async (transaction) => {
      await messageChannelCapability(transaction, { spaceId, channelId, principal }, "message_content_read");
      const rows = await transaction.query({
        name: "message_exists_v1",
        text: `SELECT message_id FROM data.messages
          WHERE space_id=$1 AND channel_id=$2 AND message_id=$3 LIMIT 1`,
        values: [spaceId, channelId, messageId], maxRows: 1,
      });
      return rows.length > 0;
    });
  }

  async mutationCandidateInTx(
    transaction: DatabaseTransaction,
    input: {
      spaceId: string;
      channelId: string;
      messageId: string;
      principal: MessagePrincipal;
      family?: MessageMutationFamily;
      access?: MessageMutationAccess;
      lock?: boolean;
      includeDeleted?: boolean;
    },
  ): Promise<Record<string, unknown>> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const channelId = bounded(input.channelId, "channelId");
    const messageId = bounded(input.messageId, "messageId");
    const access = input.family !== undefined
      ? MESSAGE_MUTATION_ACCESS[input.family]
      : (input.access ?? "author");
    const row = await mutableMessage(
      transaction,
      { spaceId, channelId, messageId, principal: input.principal },
      input.lock === true,
      access,
      input.includeDeleted,
    );
    await hydrateTombstoneSenders(transaction, spaceId, [row]);
    return serializeMessage(row);
  }

  async mutationCandidatesInTx(
    transaction: DatabaseTransaction,
    input: {
      spaceId: string;
      channelId: string;
      entries: readonly {
        messageId: string;
        family?: MessageMutationFamily;
        access?: MessageMutationAccess;
      }[];
      principal: MessagePrincipal;
      lock?: boolean;
    },
  ): Promise<Map<string, Record<string, unknown>>> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const channelId = bounded(input.channelId, "channelId");
    const normalized = input.entries.map((entry) => ({
      messageId: bounded(entry.messageId, "messageId"),
      access: entry.family !== undefined
        ? MESSAGE_MUTATION_ACCESS[entry.family]
        : (entry.access ?? "author"),
    }));
    const rowsById = await mutableMessagesBatch(
      transaction,
      { spaceId, channelId, entries: normalized, principal: input.principal },
      input.lock === true,
    );
    const rows = [...rowsById.values()];
    await hydrateTombstoneSenders(transaction, spaceId, rows);
    const out = new Map<string, Record<string, unknown>>();
    for (const [messageId, row] of rowsById) {
      out.set(messageId, serializeMessage(row));
    }
    return out;
  }

  async mutationCandidate(input: {
    loadDocument?: boolean;
    requestId: string;
    spaceId: string;
    channelId: string;
    messageId: string;
    principal: MessagePrincipal;
    family?: MessageMutationFamily;
    access?: MessageMutationAccess;
    /** Only delete retry preflight may inspect an already-deleted row; current authorization still applies. */
    includeDeleted?: boolean;
  }): Promise<Record<string, unknown>> {
    const { requestId, spaceId, channelId, principal, messageId } = messageIdentity(input);
    const access = input.family !== undefined
      ? MESSAGE_MUTATION_ACCESS[input.family]
      : (input.access ?? "author");
    // XMATRIX-HUB-HX: lock-free candidate reads must not end in a COMMIT whose
    // lost reply would surface as DatabaseCommitUnknownError. Each statement
    // runs as its own single_read on one request-local session; callers still
    // recheck the row lock and expected version in their writing transaction.
    const placement = await this.placement(requestId, "message.mutation-candidate", spaceId);
    const session = typeof this.database.openSession === "function" ? this.database.openSession() : undefined;
    try {
      const read = singleReadStatements(session ?? this.database, {
        requestId, operation: "message.mutation-candidate",
        placement: { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
      });
      const row = await mutableMessage(
        read, { spaceId, channelId, messageId, principal }, false, access, input.includeDeleted, input.loadDocument,
      );
      await hydrateTombstoneSenders(read, spaceId, [row]);
      return input.loadDocument && row.crdt_state ? { ...serializeMessage(row), crdtState: row.crdt_state } : serializeMessage(row);
    } finally {
      await session?.close();
    }
  }

  async senderRepairCandidate(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    messageId: string;
    principal: MessagePrincipal;
  }): Promise<Record<string, unknown>> {
    const { requestId, spaceId, channelId, principal, messageId } = messageIdentity(input);
    return this.inSpace(requestId, "message.sender-repair-candidate", spaceId, async (transaction) => {
      await messageChannelCapability(transaction, { spaceId, channelId, principal },
        "message_maintenance_repair");
      const rows = await transaction.query<MessageRow>({
        name: "message_sender_repair_candidate_v1",
        text: `SELECT message_id, channel_id, timeline_sequence, entity_version, author_kind,
            author_id, message_kind, content_hash, payload_kind, payload_ref, reactions_json,
            annotations_json, attachments_json, sent_at, edited_at, recalled_at, deleted_at,
            updated_at, search_rank_sequence, codec_id, payload_schema_version,
            field_presence_base64, payload_bundle_base64, body_hash, sender_snapshot_digest,
            record_digest, record_encoded_bytes
          FROM data.messages WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
            AND deleted_at IS NULL LIMIT 1`,
        values: [spaceId, channelId, messageId], maxRows: 1,
      });
      if (!rows[0]) throw new MessageAuthorityError("message_not_found", 404, "Message not found");
      return serializeMessage(rows[0]);
    });
  }

  async threadRoot(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    messageId: string;
    sequence: number;
    principal: MessagePrincipal;
  }): Promise<Record<string, unknown>> {
    const { requestId, spaceId, channelId, principal, messageId } = messageIdentity(input);
    const sequence = positive(input.sequence, "sequence");
    return this.inSpace(requestId, "message.thread-root", spaceId, async (transaction) => {
      await messageChannelCapability(transaction, { spaceId, channelId, principal },
        "message_active_command_preflight");
      const rows = await transaction.query<MessageRow>({
        name: "message_thread_root_v1",
        text: `SELECT message_id, channel_id, timeline_sequence, entity_version, author_kind,
            author_id, message_kind, content_hash, payload_kind, payload_ref, reactions_json,
            annotations_json, attachments_json, sent_at, edited_at, recalled_at, deleted_at,
            updated_at, search_rank_sequence, codec_id, payload_schema_version,
            field_presence_base64, payload_bundle_base64, body_hash, sender_snapshot_digest,
            record_digest, record_encoded_bytes
          FROM data.messages WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
            AND timeline_sequence = $4 AND deleted_at IS NULL LIMIT 1`,
        values: [spaceId, channelId, messageId, sequence], maxRows: 1,
      });
      const row = rows[0];
      if (!row || row.recalled_at !== null ||
          (row.author_kind !== "user" && row.author_kind !== "agent") || !row.message_kind) {
        throw new MessageAuthorityError(
          "thread_root_unavailable", 409,
          "Thread root is no longer a live supported message in the parent Channel",
        );
      }
      return {
        messageId: row.message_id,
        channelId: row.channel_id,
        sequence: Number(row.timeline_sequence),
        authorKind: row.author_kind,
        authorId: row.author_id,
        messageKind: row.message_kind,
        entityVersion: Number(row.entity_version),
        sentAt: iso(row.sent_at),
        ...(row.edited_at ? { editedAt: iso(row.edited_at) } : {}),
        payloadKind: row.payload_kind,
        payloadSchemaVersion: row.payload_schema_version,
        bodyHash: row.body_hash,
        senderSnapshotDigest: row.sender_snapshot_digest,
        recordDigest: row.record_digest,
        recordEncodedBytes: row.record_encoded_bytes === null ? null : Number(row.record_encoded_bytes),
        searchRankSeq: row.search_rank_sequence,
        ...(row.payload_bundle_base64 ? { payloadBundleBase64: row.payload_bundle_base64 } : {}),
      };
    });
  }

  async annotationMessageId(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    annotationId: string;
    principal: MessagePrincipal;
  }): Promise<string> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    const annotationId = bounded(input.annotationId, "annotationId");
    return this.inSpace(requestId, "message.annotation-resolve", spaceId, async (transaction) => {
      await messageChannelCapability(transaction, { spaceId, channelId, principal },
        "message_active_command_preflight");
      const rows = await transaction.query<QueryResultRow & { message_id: string | null }>({
        name: "message_annotation_resolve_v1",
        text: `SELECT message_id FROM data.message_annotations WHERE space_id = $1
          AND channel_id = $2 AND annotation_id = $3 LIMIT 1`,
        values: [spaceId, channelId, annotationId], maxRows: 1,
      });
      if (!rows[0]?.message_id) throw new MessageAuthorityError(
        "annotation_not_found", 404, "Annotation not found",
      );
      return rows[0].message_id;
    });
  }

  async updatePrepared(input: PostgresMessageMutationBase & {
    treeEdits?: readonly import("./document-crdt.js").TreeEdit[];
    prepared: PreparedPostgresMessageRecord;
    editedAt: string;
    family?: MessageEditFamily;
    recordBlockRevision?: boolean;
    sourceExecutionId?: string | null;
    previousBody?: string | null;
    nextBody?: string | null;
    coalesceWindowMs?: number;
    launch?: boolean;
    invocationSelections?: unknown;
    recoveryOpIds?: readonly string[];
    /** When false (e.g., 3-way merge dropped incoming hunk or no-op body), only queries already-settled ops without inserting new ones. */
    settleRecoveryOpIds?: boolean;
    bumpContentRevision?: boolean;
    includeLiveRouting?: boolean;
    /** Empty for all peers, directed for mentions, null for context-only mutations. */
    wakeMentionScope?: string | null;
    editedBy?: Record<string, unknown> | null;
  }): Promise<Record<string, unknown>> {
    const mutation = messageMutation(input);
    const { spaceId, channelId, principal, commandId, messageId, expectedVersion, requestDigest } = mutation;
    const normalizedRecoveryOpIds = normalizeDocumentRecoveryOpIds(input.recoveryOpIds);
    const access = MESSAGE_MUTATION_ACCESS[input.family ?? "edit-message"];
    return this.mutateMessage(mutation, "message.edit", "message-edit", access, async (transaction, candidate) => {
      if (candidate.recalled_at !== null || candidate.payload_bundle_base64 === null) {
        throw new MessageAuthorityError("message_not_editable", 409, "Message cannot be edited");
      }
      const now = timestamp(input.editedAt, "editedAt");
      const entityVersion = expectedVersion + 1;
      const { bodyHash, recordDigest, senderSnapshotDigest } = preparedDigests(input.prepared);
      const nextBodyText = typeof input.nextBody === "string" ? input.nextBody : "";
      const agentInvocationTargetsJson = await prepareEditInvocationTargetsJson(transaction, {
        spaceId,
        channelId,
        principal,
        entityVersion,
        bodyHash,
        nextBodyText,
        ...(input.launch !== undefined ? { launch: input.launch } : {}),
        ...(input.invocationSelections !== undefined ? { invocationSelections: input.invocationSelections } : {}),
      });
      if (normalizedRecoveryOpIds.length > 0) {
        await assertNoDuplicateSettledRecoveryOps(transaction, { spaceId, docId: messageId, opIds: normalizedRecoveryOpIds });
      }
      const document = typeof input.previousBody === "string" && typeof input.nextBody === "string"
        && input.previousBody !== input.nextBody
        ? openDocumentCrdt(input.previousBody, candidate.crdt_state).advance(input.nextBody, input.treeEdits) : undefined;
      await applyMessageEditRowUpdate(transaction, {
        spaceId, channelId, messageId, expectedVersion, entityVersion,
        bodyHash, senderSnapshotDigest, recordDigest, now, prepared: input.prepared,
        crdtState: document?.encode(),
        nextBody: input.nextBody,
        ...(agentInvocationTargetsJson !== undefined ? { agentInvocationTargetsJson } : {}),
      });
      if (input.recordBlockRevision === true) {
        await recordMessageBlockRevision(transaction, mutation, candidate, {
          entityVersion, kind: "edit",
          previousBody: input.previousBody ?? null,
          nextBody: input.nextBody ?? null,
          nextPayloadBundleBase64: input.prepared.payloadBundleBase64,
          nextContentHash: bodyHash,
          sourceExecutionId: input.sourceExecutionId ?? null,
          ...(input.coalesceWindowMs !== undefined ? { coalesceWindowMs: input.coalesceWindowMs } : {}),
          now,
        });
      }
      const allowInsert = input.settleRecoveryOpIds !== false
        && (input.previousBody === undefined || input.nextBody === undefined || input.previousBody !== input.nextBody);
      const settledRecoveryOpIds = await settleDocumentRecoveryOpsInTx(transaction, {
        spaceId, docId: messageId, opIds: normalizedRecoveryOpIds, appliedVersion: entityVersion, allowInsert,
      });
      if (document && Array.isArray(candidate.annotations_json) && candidate.annotations_json.length
        && typeof input.previousBody === "string" && typeof input.nextBody === "string") {
        await reanchorDocumentCommentAnnotationsInTx(transaction, {
          spaceId, channelId, messageId, now, document, previousBody: input.previousBody, nextBody: input.nextBody,
        });
      }
      const movedComments = document && candidate.has_document_comments && typeof input.previousBody === "string" && typeof input.nextBody === "string"
        && input.previousBody !== input.nextBody && await commitFlowBlockInTx(transaction, {
          spaceId, channelId, blockId: messageId, now, document, previousBody: input.previousBody, nextBody: input.nextBody,
        });
      const result = {
        messageId, channelId, sequence: Number(candidate.timeline_sequence), entityVersion,
        editedAt: now, committedAt: now, bodyHash, senderSnapshotDigest, recordDigest,
        ...(settledRecoveryOpIds ? { settledRecoveryOpIds } : {}),
      };
      const contentRevision = await finalizeMutation(transaction, {
        spaceId, channelId, messageId, commandId, commandKind: "message-edit", requestDigest,
        entityVersion, mutationKind: "edit",
        mutation: editMutationPayload(recordDigest, bodyHash, input),
        principal, result, now,
        ...(input.bumpContentRevision === false ? { bumpContentRevision: false } : {}),
      });
      const liveRouting = await optionalMutationLiveRouting(
        transaction, spaceId, channelId, principal, input.includeLiveRouting,
      );
      return {
        ...(movedComments ? { movedComments: true } : {}),
        ...result,
        ...(contentRevision !== undefined ? { contentRevision } : {}),
        ...(liveRouting !== undefined ? { liveRouting } : {}),
      };
    });
  }

  private async runChannelMoveCommand(
    input: MessageMoveCommandBase,
    operation: "message.move" | "message.move-revert",
    commandKind: "message-move" | "message-move-revert",
    work: (ctx: {
      transaction: DatabaseTransaction;
      candidate: MutableMessageRow;
      spaceId: string;
      channelId: string;
      messageId: string;
      commandId: string;
      requestDigest: string;
      principal: MessagePrincipal;
      now: string;
    }) => Promise<Record<string, unknown>>,
  ): Promise<Record<string, unknown>> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    const commandId = bounded(input.commandId, "commandId");
    const requestDigest = digest(input.requestDigest, "requestDigest");
    const messageId = bounded(input.messageId, "messageId");
    const now = input.movedAt === undefined ? new Date().toISOString() : timestamp(input.movedAt, "movedAt");
    return this.inSpace(requestId, operation, spaceId, async (transaction) => {
      await lockChannelMoves(transaction, spaceId, channelId);
      const replay = await mutationReplay(transaction, {
        spaceId, commandId, commandKind, requestDigest,
      });
      if (replay) return replay;
      const candidate = await mutableMessage(
        transaction, { spaceId, channelId, messageId, principal }, true, "participant",
      );
      if (candidate.recalled_at !== null) {
        throw new MessageAuthorityError("message_not_movable", 409, "Recalled message cannot be moved");
      }
      return work({
        transaction, candidate, spaceId, channelId, messageId, commandId, requestDigest, principal, now,
      });
    });
  }

  async moveMessage(input: MessageMoveCommandBase & {
    afterMessageId?: string;
    underMessageId?: string;
  }): Promise<Record<string, unknown>> {
    const { afterMessageId, underMessageId } = parsePlacementTargetIds(input, true);
    const mode: "after" | "under" = underMessageId !== undefined ? "under" : "after";
    const targetId = (underMessageId ?? afterMessageId)!;
    if (targetId === bounded(input.messageId, "messageId")) {
      throw new MessageAuthorityError(
        "invalid_position_target", 400, "Cannot move a block relative to itself",
      );
    }
    return this.runChannelMoveCommand(input, "message.move", "message-move", async (ctx) => {
      const { transaction, candidate, spaceId, channelId, messageId, commandId, requestDigest, principal, now } = ctx;
      const children = await transaction.query<StoredMessageRow>({
        name: "message_move_children_lock_v1",
        text: `SELECT * FROM data.messages
          WHERE space_id = $1 AND channel_id = $2 AND parent_message_id = $3 AND deleted_at IS NULL
          ORDER BY (COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C") ASC,
                   (message_id COLLATE "C") ASC
          FOR UPDATE`,
        values: [spaceId, channelId, messageId],
        maxRows: 10_000,
      });
      if (children.some((child) => child.message_id === targetId)) {
        throw new MessageAuthorityError(
          "invalid_position_target", 400, "Cannot move a block relative to one of its own child blocks",
        );
      }
      if (mode === "under" && children.length > 0) {
        throw new MessageAuthorityError(
          "cannot_nest_parent_block", 400,
          "Cannot move a block that has child blocks under another block (nesting is capped at one level); move it with after:<targetId> instead",
        );
      }
      const placement = await resolveBlockPlacement(transaction, {
        spaceId, channelId, mode, targetId,
        excludeMessageIds: [messageId, ...children.map((child) => child.message_id)],
        allowDeletedTarget: false,
      });
      if (children.length > 0 && placement.resolvedParentId !== null) {
        throw new MessageAuthorityError(
          "cannot_nest_parent_block", 400,
          "Cannot move a block that has child blocks inside another block's children (nesting is capped at one level); move it with after:<topLevelBlockId> instead",
        );
      }
      // Preserve eff_pos < defaultMessagePosition(max_seq + 1) when moving to the tail so
      // future tail appends with position = NULL always sort strictly after moved blocks.
      const upperBound = placement.hi ?? defaultMessagePosition(BigInt(Math.max(1, placement.maxSequence)) + 1n);
      const newPosition = allocateBlockPosition(placement.lo, upperBound, {
        spaceId, channelId, messageId, targetId, mode,
      });
      const updatedRow = (await transaction.query<StoredMessageRow>({
        name: "message_move_update_v2",
        text: `WITH updated AS (
          UPDATE data.messages
            SET position = $4, parent_message_id = $5, moved_at = $6, updated_at = $6,
                invocation_input_version = COALESCE(invocation_input_version, entity_version),
                entity_version = entity_version + 1
            WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
            RETURNING *
        ), doc_block AS (
          UPDATE data.channel_document_blocks
            SET position = COALESCE(updated.position, lpad(updated.timeline_sequence::text, 19, '0')),
                entity_version = updated.entity_version,
                updated_at = GREATEST(data.channel_document_blocks.updated_at, updated.updated_at)
            FROM updated
            WHERE data.channel_document_blocks.space_id = updated.space_id
              AND data.channel_document_blocks.channel_id = updated.channel_id
              AND data.channel_document_blocks.block_id = updated.message_id
        ) SELECT * FROM updated`,
        values: [spaceId, channelId, messageId, newPosition, placement.resolvedParentId, now],
        maxRows: 1,
      }))[0]!;
      let cursorLo = newPosition;
      const updatedChildRows: StoredMessageRow[] = [];
      const movedChildren: MovedChildTransition[] = [];
      for (const child of children) {
        const nextChildPos = allocateBlockPosition(cursorLo, upperBound, {
          spaceId, channelId, messageId: child.message_id, parentMessageId: messageId, targetId, mode,
        });
        const updatedChild = (await transaction.query<StoredMessageRow>({
          name: "message_move_child_update_v2",
          text: `WITH updated AS (
            UPDATE data.messages
              SET position = $4, moved_at = $5, updated_at = $5,
                  invocation_input_version = COALESCE(invocation_input_version, entity_version),
                  entity_version = entity_version + 1
              WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
              RETURNING *
          ), doc_block AS (
            UPDATE data.channel_document_blocks
              SET position = COALESCE(updated.position, lpad(updated.timeline_sequence::text, 19, '0')),
                  entity_version = updated.entity_version,
                  updated_at = GREATEST(data.channel_document_blocks.updated_at, updated.updated_at)
              FROM updated
              WHERE data.channel_document_blocks.space_id = updated.space_id
                AND data.channel_document_blocks.channel_id = updated.channel_id
                AND data.channel_document_blocks.block_id = updated.message_id
          ) SELECT * FROM updated`,
          values: [spaceId, channelId, child.message_id, nextChildPos, now],
          maxRows: 1,
        }))[0]!;
        updatedChildRows.push(updatedChild);
        movedChildren.push({
          messageId: child.message_id,
          fromPosition: child.position ?? null,
          toPosition: nextChildPos,
          entityVersion: Number(updatedChild.entity_version),
        });
        cursorLo = nextChildPos;
      }
      return finalizeMoveCommit(transaction, {
        spaceId, channelId, messageId, commandId, commandKind: "message-move", requestDigest,
        principal, actorSnapshot: input.actorSnapshot,
        fromPosition: candidate.position ?? null,
        fromParentMessageId: candidate.parent_message_id ?? null,
        toPosition: newPosition,
        toParentMessageId: placement.resolvedParentId,
        targetKind: mode, targetMessageId: targetId, revertedMoveId: null,
        updatedRow, updatedChildRows, movedChildren,
        afterMessageId: mode === "after" ? targetId : undefined,
        now, iso,
        normalizeCreate: (id) => normalizeMessageCreateEvent(transaction, { spaceId, channelId, messageId: id }),
      });
    });
  }

  async revertMessageMove(input: MessageMoveCommandBase): Promise<Record<string, unknown>> {
    return this.runChannelMoveCommand(input, "message.move-revert", "message-move-revert", async (ctx) => {
      const { transaction, candidate, spaceId, channelId, messageId, commandId, requestDigest, principal, now } = ctx;
      const latest = (await transaction.query<MessageMoveProvenanceRow>({
        name: "message_move_latest_v1",
        text: `SELECT * FROM data.message_moves
          WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
          ORDER BY entity_version DESC, moved_at DESC
          LIMIT 1`,
        values: [spaceId, channelId, messageId],
        maxRows: 1,
      }))[0];
      if (!latest) {
        throw new MessageAuthorityError("move_not_found", 404, "Message has no move history to revert");
      }
      if (latest.target_kind === "revert") {
        throw new MessageAuthorityError("move_already_reverted", 409, "Latest move was already reverted");
      }
      let restoredParentId: string | null = latest.from_parent_message_id;
      const latestMovedAt = iso(latest.moved_at) ?? now;
      const hasMoveAtOrAfter = async (targetMessageId: string): Promise<boolean> => {
        const rows = await transaction.query({
          name: "message_move_revert_newer_move_v1",
          text: `SELECT 1 FROM data.message_moves
            WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
              AND moved_at >= $4::timestamptz
            LIMIT 1`,
          values: [spaceId, channelId, targetMessageId, latestMovedAt],
          maxRows: 1,
        });
        return Boolean(rows[0]);
      };
      if (restoredParentId !== null) {
        const parentRows = await transaction.query<QueryResultRow & { parent_message_id: string | null }>({
          name: "message_move_revert_parent_check_v2",
          text: `SELECT parent_message_id FROM data.messages
            WHERE space_id = $1 AND channel_id = $2 AND message_id = $3 AND deleted_at IS NULL LIMIT 1`,
          values: [spaceId, channelId, restoredParentId],
          maxRows: 1,
        });
        if (!parentRows[0]) {
          restoredParentId = null;
        } else if (parentRows[0].parent_message_id !== null || await hasMoveAtOrAfter(restoredParentId)) {
          throw new MessageAuthorityError(
            "move_revert_target_moved", 409,
            `Cannot revert this block back under ${restoredParentId} because that parent block has moved since; place it again with under:${restoredParentId}`,
          );
        }
      }
      if (restoredParentId !== null) {
        const existingChild = await transaction.query({
          name: "message_move_revert_children_guard_v1",
          text: `SELECT 1 FROM data.messages
            WHERE space_id = $1 AND channel_id = $2 AND parent_message_id = $3 AND deleted_at IS NULL
            LIMIT 1`,
          values: [spaceId, channelId, messageId],
          maxRows: 1,
        });
        if (existingChild[0]) {
          throw new MessageAuthorityError(
            "cannot_nest_parent_block", 409,
            "Cannot revert this block back under its previous parent because it now has child blocks (nesting is capped at one level); move it with after:<targetId> instead",
          );
        }
      }
      const updatedRow = (await transaction.query<StoredMessageRow>({
        name: "message_move_revert_update_v2",
        text: `WITH updated AS (
          UPDATE data.messages
            SET position = $4, parent_message_id = $5, moved_at = $6, updated_at = $6,
                invocation_input_version = COALESCE(invocation_input_version, entity_version),
                entity_version = entity_version + 1
            WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
            RETURNING *
        ), doc_block AS (
          UPDATE data.channel_document_blocks
            SET position = COALESCE(updated.position, lpad(updated.timeline_sequence::text, 19, '0')),
                entity_version = updated.entity_version,
                updated_at = GREATEST(data.channel_document_blocks.updated_at, updated.updated_at)
            FROM updated
            WHERE data.channel_document_blocks.space_id = updated.space_id
              AND data.channel_document_blocks.channel_id = updated.channel_id
              AND data.channel_document_blocks.block_id = updated.message_id
        ) SELECT * FROM updated`,
        values: [spaceId, channelId, messageId, latest.from_position, restoredParentId, now],
        maxRows: 1,
      }))[0]!;
      const updatedChildRows: StoredMessageRow[] = [];
      const revertedChildren: MovedChildTransition[] = [];
      const recordedChildren = Array.isArray(latest.moved_children_json) ? latest.moved_children_json : [];
      for (const childEntry of recordedChildren) {
        if (!childEntry || typeof childEntry.messageId !== "string") continue;
        const currentChild = (await transaction.query<StoredMessageRow>({
          name: "message_move_revert_child_lock_v1",
          text: `SELECT * FROM data.messages
            WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
              AND parent_message_id = $4 AND deleted_at IS NULL
            LIMIT 1 FOR UPDATE`,
          values: [spaceId, channelId, childEntry.messageId, messageId],
          maxRows: 1,
        }))[0];
        if (!currentChild) continue;
        // Skip restoring a child that was independently moved after the parent move being reverted.
        if (await hasMoveAtOrAfter(childEntry.messageId)) continue;
        const restoredChild = (await transaction.query<StoredMessageRow>({
          name: "message_move_revert_child_update_v2",
          text: `WITH updated AS (
            UPDATE data.messages
              SET position = $4, moved_at = $5, updated_at = $5,
                  invocation_input_version = COALESCE(invocation_input_version, entity_version),
                  entity_version = entity_version + 1
              WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
              RETURNING *
          ), doc_block AS (
            UPDATE data.channel_document_blocks
              SET position = COALESCE(updated.position, lpad(updated.timeline_sequence::text, 19, '0')),
                  entity_version = updated.entity_version,
                  updated_at = GREATEST(data.channel_document_blocks.updated_at, updated.updated_at)
              FROM updated
              WHERE data.channel_document_blocks.space_id = updated.space_id
                AND data.channel_document_blocks.channel_id = updated.channel_id
                AND data.channel_document_blocks.block_id = updated.message_id
          ) SELECT * FROM updated`,
          values: [spaceId, channelId, childEntry.messageId, childEntry.fromPosition ?? null, now],
          maxRows: 1,
        }))[0]!;
        updatedChildRows.push(restoredChild);
        revertedChildren.push({
          messageId: childEntry.messageId,
          fromPosition: currentChild.position ?? null,
          toPosition: childEntry.fromPosition ?? null,
          entityVersion: Number(restoredChild.entity_version),
        });
      }
      let afterMessageId: string | undefined;
      if (restoredParentId === null) {
        const restoredEffPos = effectiveMessagePosition(updatedRow);
        const predecessor = (await transaction.query<QueryResultRow & { message_id: string }>({
          name: "message_move_revert_predecessor_v1",
          text: `SELECT message_id FROM data.messages
            WHERE space_id = $1 AND channel_id = $2 AND deleted_at IS NULL AND message_id <> $3
              AND (
                (COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C") < ($4::text COLLATE "C")
                OR (
                  (COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C") = ($4::text COLLATE "C")
                  AND (message_id COLLATE "C") < ($3::text COLLATE "C")
                )
              )
            ORDER BY (COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C") DESC,
                     (message_id COLLATE "C") DESC
            LIMIT 1`,
          values: [spaceId, channelId, messageId, restoredEffPos],
          maxRows: 1,
        }))[0];
        if (predecessor) afterMessageId = predecessor.message_id;
      }
      return finalizeMoveCommit(transaction, {
        spaceId, channelId, messageId, commandId, commandKind: "message-move-revert", requestDigest,
        principal, actorSnapshot: input.actorSnapshot,
        fromPosition: candidate.position ?? null,
        fromParentMessageId: candidate.parent_message_id ?? null,
        toPosition: latest.from_position,
        toParentMessageId: restoredParentId,
        targetKind: "revert", targetMessageId: latest.target_message_id, revertedMoveId: latest.move_id,
        updatedRow, updatedChildRows, movedChildren: revertedChildren,
        afterMessageId, now, iso,
        normalizeCreate: (id) => normalizeMessageCreateEvent(transaction, { spaceId, channelId, messageId: id }),
      });
    });
  }

  async listMessageMoves(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    messageId: string;
    principal: MessagePrincipal;
    limit?: number;
  }): Promise<MessageMoveRecord[]> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    const messageId = bounded(input.messageId, "messageId");
    const limit = Math.min(Math.max(1, Math.trunc(input.limit ?? 50)), 200);
    return this.inSpace(requestId, "message.move-list", spaceId, async (transaction) => {
      await messageChannelCapability(transaction, { spaceId, channelId, principal }, "message_content_read");
      const rows = await transaction.query<MessageMoveProvenanceRow>({
        name: "message_move_list_v1",
        text: `SELECT * FROM data.message_moves
          WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
          ORDER BY entity_version DESC, moved_at DESC
          LIMIT $4`,
        values: [spaceId, channelId, messageId, limit],
        maxRows: limit,
      });
      const requiredIso = (value: Date | string) => iso(value) ?? new Date(0).toISOString();
      return rows.map((row) => serializeMoveProvenance(row, requiredIso));
    });
  }

  async tombstone(input: PostgresMessageMutationBase & {
    kind: "recall" | "delete";
    /** Non-prose blocks escalated by Hub's tombstone gate require original-author or Space admin authority. */
    escalatedAuthorOnly?: boolean;
    redactedContentHash: string;
    recordBlockRevision?: boolean;
    sourceExecutionId?: string | null;
    previousBody?: string | null;
    occurredAt?: string;
  }): Promise<Record<string, unknown>> {
    const mutation = messageMutation(input);
    const { spaceId, channelId, principal, commandId, messageId, expectedVersion, requestDigest } = mutation;
    const redactedContentHash = digest(input.redactedContentHash, "redactedContentHash");
    const commandKind = `message-${input.kind}`;
    const family: "recall-message" | "delete-message" = input.kind === "recall" ? "recall-message" : "delete-message";
    const access: MessageMutationAccess = input.escalatedAuthorOnly === true
      ? "author"
      : MESSAGE_MUTATION_ACCESS[family];
    return this.mutateMessage(mutation, commandKind, commandKind, access, async (transaction, candidate) => {
      const now = input.occurredAt === undefined ? new Date().toISOString() : timestamp(input.occurredAt, "occurredAt");
      const entityVersion = expectedVersion + 1;
      await applyMessageTombstoneRowUpdate(transaction, {
        spaceId, channelId, messageId, expectedVersion, entityVersion,
        kind: input.kind, now, redactedContentHash,
      });
      if (input.recordBlockRevision === true) {
        await recordMessageBlockRevision(transaction, mutation, candidate, {
          entityVersion, kind: input.kind,
          previousBody: input.previousBody ?? null,
          nextBody: null, nextPayloadBundleBase64: null,
          nextContentHash: redactedContentHash,
          sourceExecutionId: input.sourceExecutionId ?? null, now,
        });
      }
      const result = {
        messageId, channelId, spaceId,
        visibilityScopeId: channelVisibilityScope({ mode: candidate.channel_mode, channelId: channelId, spaceId: spaceId }),
        sequence: Number(candidate.timeline_sequence), entityVersion,
        committedAt: now,
        ...(input.kind === "recall" ? { recalledAt: now } : { deletedAt: now }),
      };
      const contentRevision = await finalizeMutation(transaction, {
        spaceId, channelId, messageId, commandId, commandKind, requestDigest, entityVersion,
        mutationKind: input.kind, mutation: { redacted: true }, principal, result, now,
      });
      return contentRevision !== undefined ? { ...result, contentRevision } : result;
    });
  }

  /**
   * Executes a planned continuous-document patch (`edit` / `recall` across one
   * or more underlying storage chunks) inside one atomic PostgreSQL transaction
   * with deadlock-free sorted row locking, single-command idempotency, and zero
   * partial commits on failure.
   */
}
