import { MESSAGE_IDEMPOTENCY_COLS, MESSAGE_MUTATIONS_COLS, MESSAGE_OUTBOX_COLS, normalizeMessageCreateEvent } from "./message-maintenance-sql.js";
export {
  MESSAGE_IDEMPOTENCY_COLS, MESSAGE_MUTATIONS_COLS, MESSAGE_OUTBOX_COLS,
  expireAppAuthoredMessages, normalizeMessageCreateEvent, normalizeMessageCreateEventsBatch,
} from "./message-maintenance-sql.js";
import { databaseRequestContext } from "./context.js";
import { advanceChannelContentRevisionCte, runControlCommand, runControlCommitCheck } from "./control-command.js";
import { requireRow } from "./control-error.js";
import { withSingleReadStatements } from "./single-read-statements.js";
import { agentRunForbiddenReason, lockAgentRunChannels, requireAgentChannelAccess } from "./agent-channel-access.js";
import type { QueryResultRow } from "pg";
import { declaredWaitStandsSql } from "./message-attention-wait.js";
import { requireRunRegistrationAccess } from "./agent-registration-run.js";
import {
  ACTIVE_RUN_STATUS_SQL, ONBOARDING_MESSAGE_KIND, channelVisibilityScope,
  isDismissibleProblemMessageKind, isHumanReadOnlyBlockKind, parseAgentRegistrationKey,
  repoSummonReference, type AgentRegistrationKey, type ChannelFreshInkReadState,
} from "@xmatrix/protocol";
import type { ResolvedMessageWorkTarget } from "./message-work-target.js";
import type { AuthorityDatabase, DatabaseQuery, DatabaseTransaction } from "./contracts.js";
import { commandFields } from "./command-fields.js";
import { readSpaceCommandReplay } from "./command-replay.js";
import { checkedStoredIso } from "./stored-values.js";
import { channelCapabilityCte, channelCapabilityPredicate, requireChannelCapability, type ChannelCapability, type ChannelCapabilityGrant } from "./channel-capability-policy.js";
import { spaceBilling, type SpaceBillingPolicy } from "@xmatrix/billing";
import { MessageAuthorityError } from "./message-authority-error.js";
import { storedMessagePreview, type MessagePreview } from "./message-preview.js";
import { PostgresSpacePlacementDirectory, type SpacePlacement } from "./placement.js";
import { compact, optTrimmed } from "./row-codec.js";
import { serializeMessageRow, type MessageRow as StoredMessageRow } from "./message-row.js";
import { recordBlockRevisionMutation } from "./block-revision-control.js";
import type { BlockActorRef } from "./block-store.js";
import { parseContentRevision } from "./message-move.js";
import { runMessageEditRowUpdate, runMessageRestoreRowUpdate, runMessageTombstoneRowUpdate } from "./message-document-patch.js";

export const MESSAGE_ATTACHMENT_REFS_COLS = `space_id, attachment_id, message_id, channel_id, owner_user_id, object_key,
  content_hash, encoded_bytes, mime_type, name, presentation_residual_json,
  version, created_at, updated_at`;

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export async function runInSpaceTransaction<T>(
  database: AuthorityDatabase,
  input: {
    requestId: string; operation: string; spaceId: string;
    resolvedPlacement?: { shardId: string; placementEpoch: number };
    singleRead?: boolean; retry?: boolean;
  },
  work: (transaction: DatabaseTransaction) => Promise<T>,
): Promise<T> {
  const placement = input.resolvedPlacement ?? await new PostgresSpacePlacementDirectory(database).resolve(
    { requestId: input.requestId, operation: `${input.operation}.placement` }, input.spaceId,
  );
  const context = databaseRequestContext({
    requestId: input.requestId, operation: input.operation,
    placement: { spaceId: input.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
  });
  return runControlCommand(database, { context, singleRead: input.singleRead, retry: input.retry }, work);
}

export function isoWith(code: string, message: string): (value: Date | string | null | undefined) => string | null {
  return (value) => value === null || value === undefined ? null
    : checkedStoredIso(value, () => new MessageAuthorityError(code, 500, message));
}

export const messageCapabilityError = (failure: {
  code: "channel_not_found"; status: 404; message: string;
}) => new MessageAuthorityError(failure.code, failure.status, failure.message);

export function messageChannelCapability(
  transaction: DatabaseTransaction,
  input: { spaceId: string; channelId: string; principal: MessagePrincipal },
  capability: ChannelCapability,
): Promise<ChannelCapabilityGrant> {
  return requireChannelCapability(transaction, { ...input, capability, error: messageCapabilityError });
}

export function effPosSql(alias = ""): string {
  const c = (name: string) => (alias ? `${alias}.${name}` : name);
  return `(COALESCE(${c("position")}, lpad(${c("timeline_sequence")}::text, 19, '0')) COLLATE "C")`;
}

export function channelCapabilityInputCte(
  inputCte: string, spaceParam: string, channelParam: string, kindParam: string, idParam: string,
  capability: ChannelCapability = "message_content_read",
): string {
  return `${inputCte} AS (
      SELECT ${spaceParam}::text AS space_id, ${channelParam}::text AS channel_id,
        ${kindParam}::text AS principal_kind, ${idParam}::text AS principal_id
    ), ${channelCapabilityCte({ capability, inputCte })}`;
}

export function agentInstanceRegistrationJoinSql(
  instanceAlias: string, bindingAlias: string, regAlias: string, bindingSpaceSql?: string,
): string {
  return `JOIN data.run_agent_registrations ${bindingAlias} ON ${bindingAlias}.run_id=${instanceAlias}.run_id${bindingSpaceSql ? ` AND ${bindingAlias}.space_id=${bindingSpaceSql}` : ""}
    JOIN data.space_agent_registrations ${regAlias} ON ${regAlias}.space_id=${bindingAlias}.space_id
      AND ${regAlias}.owner_user_id=${bindingAlias}.owner_user_id AND ${regAlias}.machine_id=${bindingAlias}.machine_id
      AND ${regAlias}.harness=${bindingAlias}.harness`;
}

export function attentionRevisionUpsertSql(valuesOrSelectSql: string): string {
  return `INSERT INTO data.message_attention_revisions (space_id, subject_id, channel_id, revision, updated_at)
    ${valuesOrSelectSql}
    ON CONFLICT (space_id, subject_id, channel_id) DO UPDATE SET
      revision = data.message_attention_revisions.revision + 1, updated_at = EXCLUDED.updated_at`;
}

export function assertValidChannelInstanceId(raw: string | number): number {
  const channelInstanceId = Number(raw);
  if (!Number.isSafeInteger(channelInstanceId) || channelInstanceId < 1) {
    throw new MessageAuthorityError("agent_run_identity_invalid", 503, "Agent Run Instance identity is unavailable", true);
  }
  return channelInstanceId;
}

export function editResultReceipt(input: {
  kind?: "edit" | "restore"; messageId: string; channelId: string; homeContainerId?: string;
  sequence: number; entityVersion: number; restoredFromRevision?: number; now: string;
  bodyHash: string; senderSnapshotDigest: string; recordDigest: string;
  settledRecoveryOpIds?: readonly string[]; attachments?: unknown;
}): Record<string, unknown> {
  const { now, ...rest } = input;
  return compact({ ...rest, editedAt: now, committedAt: now });
}

export function tombstoneResultReceipt(input: {
  includeKind?: boolean; kind: "recall" | "delete"; messageId: string; channelId: string;
  spaceId: string; channelMode: string; sequence: number; entityVersion: number; now: string;
}): Record<string, unknown> {
  return compact({
    kind: input.includeKind ? input.kind : undefined,
    messageId: input.messageId, channelId: input.channelId, spaceId: input.spaceId,
    visibilityScopeId: channelVisibilityScope({ mode: input.channelMode, channelId: input.channelId, spaceId: input.spaceId }),
    sequence: input.sequence, entityVersion: input.entityVersion, committedAt: input.now,
    recalledAt: input.kind === "recall" ? input.now : undefined,
    deletedAt: input.kind === "delete" ? input.now : undefined,
  });
}

export const MAX_HISTORY_PAGE = 200;
export const MAX_SEARCH_CANDIDATE_PAGE = 1_000;
export const MAX_OUTLINE_CANDIDATE_SCAN = 2_000;
export const IDEMPOTENCY_TTL_MS = 30 * 24 * 60 * 60 * 1_000;

export type MessagePrincipal = {
  kind: "user" | "agent"; id: string;
  /** Server-internal proof for a collaborative write. Never part of a sender snapshot. */
  writeProof?: import("./agent-channel-access.js").AgentChannelRunProof;
};

export type PostgresMessageSenderIdentity =
  | { kind: "user"; id: string; email: string | null; displayName: string | null; avatarUrl: string | null; version: number }
  | { kind: "agent"; id: string; name: string; runtime: string; ownerUserId: string; ownerEmail: string | null; metadata: Record<string, unknown>; version: number };

export interface PostgresMessageAgentRunIdentity {
  registration: AgentRegistrationKey;
  runId: string; instanceId: string; channelId: string; channelInstanceId: number;
  repository?: string;
  presentation?: Record<string, unknown>;
  origin?: { channelId: string; runId: string; messageId?: string };
}

export interface PreparedPostgresMessageAppend {
  sequence: number; principal: MessagePrincipal;
  senderIdentity?: PostgresMessageSenderIdentity;
  agentRunIdentity?: PostgresMessageAgentRunIdentity;
  workTarget?: ResolvedMessageWorkTarget;
}

export interface PostgresMessageSequenceReservation {
  sequence: number; state: "reserved" | "committed";
}

export interface PreparedPostgresMessageRecord {
  codecId: string; payloadSchemaVersion: number;
  fieldPresenceBase64: string; payloadBundleBase64: string;
  bodyHash: string; senderSnapshotDigest: string; recordDigest: string; recordEncodedBytes: number;
  preview: MessagePreview;
  document?: { body: string; metadata?: Record<string, unknown> };
}

export interface PostgresMessagePlacement {
  spaceId: string; shardId: string; placementEpoch: number;
}

interface ChannelScopedCommand {
  requestId: string; commandId: string; requestDigest: string;
  spaceId: string; channelId: string; principal: MessagePrincipal;
}

export interface AppendPostgresMessage extends ChannelScopedCommand {
  messageId: string; sequence: number;
  senderKind: "user" | "agent" | "app" | "system"; senderId: string; messageKind: string; sentAt: string;
  prepared: Required<PreparedPostgresMessageRecord>;
  creditsWaived?: boolean;
  agentSendFingerprint?: string;
  finalReplyExecutionId?: string;
  finalReplyVoiceAction?: import("@xmatrix/protocol").VoiceAction;
  senderSnapshot: Record<string, unknown>;
  attentionTargets?: Array<{ subjectId: string; kind: "mention" | "broadcast" }>;
  attentionBody?: string;
  certifyMessageAsk?: boolean;
  awaitsResponse?: boolean;
  launch?: boolean;
  waitsOnUserIds?: string[];
  invocationSelections?: unknown;
  runProof?: { runId: string; executionKey: string; instanceId: string };
  attachments?: Record<string, unknown>[];
  attachmentOwnerUserId?: string;
  replyToMessageId?: string;
  afterMessageId?: string;
  underMessageId?: string;
  placement?: PostgresMessagePlacement;
}

interface AppendRunRow extends QueryResultRow {
  owner_user_id: string; channel_id: string; run_status: string; instance_status: string;
  instance_channel_id: string; channel_instance_id: string | number;
  presentation_json: Record<string, unknown> | null; metadata_json: Record<string, unknown> | null;
}
export interface PreparedAppendContextRow extends QueryResultRow {
  sequence: string | number; sender_identity: Record<string, unknown> | null; channel_authorized: boolean;
}
interface ReplayProbeRow extends QueryResultRow {
  command_kind: string | null; request_digest: string | null; result_json: Record<string, unknown> | null;
}
interface AppendPreflightTail extends QueryResultRow {
  duplicate_exists: boolean; reservation_channel_id: string | null;
  reservation_sequence: string | number | null; reservation_state: "reserved" | "committed" | null;
  reservation_fact_digest: string | null;
}
export interface AppendPreflightRow extends ReplayProbeRow, AppendPreflightTail {
  channel_id: string | null; channel_mode: string | null;
  channel_metadata_json: Record<string, unknown> | null; channel_authorized: boolean | null;
}
export interface AppendAgentProbeRow extends ReplayProbeRow { run_channel_id: string | null; }
export interface AppendAgentAuthorizeRow extends AppendPreflightTail {
  run_json: AppendRunRow | null; binding_json: Record<string, unknown> | null;
  members_json: Array<{ user_id: string; role: string }> | null; access_json: Record<string, unknown> | null;
  actor_channel_authorized: boolean; target_agent_authorized: boolean; target_owner_authorized: boolean;
  source_agent_authorized: boolean; source_owner_authorized: boolean; origin_message_id: string | null;
}
export interface AppendCommittedFactsRow extends QueryResultRow {
  search_rank: string; content_revision: string | number; channel_id: string;
}
export interface MessageRow extends StoredMessageRow {
  /** Set on history reads only: who a payload-less tombstone was from. */
  tombstone_sender?: Record<string, unknown>;
}
export interface ThreadSummaryRow extends QueryResultRow {
  root_message_id: string; thread_channel_id: string; thread_updated_at: Date | string;
  reply_count: string | number; reply_rows: MessageRow[];
}
export interface MutableMessageRow extends MessageRow {
  crdt_state?: Uint8Array | null; has_document_comments?: boolean; space_id: string; channel_mode: string;
}

export interface PostgresMessageMutationBase extends ChannelScopedCommand {
  messageId: string; expectedEntityVersion: number;
}

export type PostgresMessageCollectionMutation = PostgresMessageMutationBase & (
  | { kind: "reaction"; emoji: string; reactorLabel: string }
  | { kind: "annotation"; action: "upsert" | "remove"; annotationId: string; namespace?: string; payload?: Record<string, unknown>; authorLabel?: string }
  | { kind: "document-comment"; action?: "remove"; expectedAnnotationVersion: number; annotationId: string; payload: Record<string, unknown>; authorLabel: string }
  | { kind: "attachment"; action: "add" | "remove"; attachmentId?: string; sealedAttachments?: Record<string, unknown>[]; attachmentOwnerUserId?: string }
);

export interface PostgresSenderSnapshotRepair extends ChannelScopedCommand {
  agentId: string; repairedAt: string;
  repairs: Array<{
    messageId: string; expectedEntityVersion: number; expectedRecordDigest: string;
    prepared: PreparedPostgresMessageRecord;
  }>;
}

/** What xMatrix itself says is never a write the Space pays for (agent-credits.md):
 * its system notices, the welcome steps it writes under the owner's name, and the
 * summon it sends for a first message. Only people's, Agents' and apps' speech counts. */
/**
 * Who a billable message is counted against, for an itemized allowance: a
 * person by their own id, an Agent by its registration name and owner, an app
 * by its id. Read from the sender snapshot this append already fixed.
 */
export function billedAuthor(senderKind: string, senderId: string, snapshot: Record<string, unknown>,
  runOwnerUserId: string | undefined): { ownerUserId: string; name: string } {
  const text = (value: unknown) => typeof value === "string" ? value : "";
  if (senderKind === "user") return { ownerUserId: senderId, name: "" };
  if (senderKind === "agent") return {
    ownerUserId: (runOwnerUserId ?? text(snapshot.userId)).slice(0, 300),
    name: (text(snapshot.agentName) || text(snapshot.name) || senderId).slice(0, 200),
  };
  return { ownerUserId: "", name: senderId.slice(0, 200) };
}

export function isBillableMessage(senderKind: string, messageKind: string): boolean {
  return senderKind !== "system" && !messageKind.startsWith("xmatrix.system.") &&
    messageKind !== ONBOARDING_MESSAGE_KIND;
}

export const { text: bounded, positive, nonnegative, timestamp, hexDigest: digest } = commandFields((field) =>
  new MessageAuthorityError("invalid_command", 400, `${field} is invalid`));

const attentionSummaryCols = (alias = "") => {
  const c = (name: string) => (alias ? `${alias}.${name}` : name);
  return `COUNT(*) AS unread_count,
    (ARRAY_AGG(${c("message_id")} ORDER BY ${c("timeline_sequence")} DESC))[1] AS message_id,
    (ARRAY_AGG(${c("kind")} ORDER BY ${c("timeline_sequence")} DESC))[1] AS kind,
    MAX(${c("timeline_sequence")}) AS timeline_sequence,
    (ARRAY_AGG(${c("created_at")} ORDER BY ${c("timeline_sequence")} DESC))[1] AS created_at,
    ARRAY_AGG(DISTINCT ${c("kind")}) AS kinds`;
};

function serializeAttentionSummary(
  channelId: string, row: QueryResultRow, formatAt: (value: Date | string) => string,
): Record<string, unknown> {
  const at = formatAt(row.created_at);
  return {
    channelId, unreadAttentionCount: Number(row.unread_count), lastAttentionAt: at,
    lastMessageId: String(row.message_id), lastMessageSequence: Number(row.timeline_sequence),
    primaryTriggerKind: String(row.kind ?? ""),
    triggerKinds: ["broadcast", "mention", "reply"].filter((kind) => Array.isArray(row.kinds) && row.kinds.includes(kind)),
    updatedAt: at,
  };
}

/** What still waits on a reader in a conversation after a read: the mentions they
 * have not answered and anything past their cursor, as a catalog read reports it.
 * Read at answer time, never stored with the command's replayable result. */
export async function remainingAttention(
  transaction: DatabaseTransaction, spaceId: string, channelId: string, subjectId: string, ackedSequence: number,
): Promise<Record<string, unknown> | undefined> {
  const [waiting] = await transaction.query<QueryResultRow>({
    name: "message_ack_attention_summary_v2",
    text: `SELECT ${attentionSummaryCols()} FROM data.message_attention item
      WHERE item.space_id=$1 AND item.subject_id=$2 AND item.channel_id=$3
        AND (${declaredWaitStandsSql("item")} OR item.timeline_sequence>$4)`,
    values: [spaceId, subjectId, channelId, ackedSequence], maxRows: 1,
  });
  if (!waiting || Number(waiting.unread_count) <= 0 || !waiting.message_id || !waiting.created_at) return undefined;
  return serializeAttentionSummary(
    channelId, waiting, (value) => (value instanceof Date ? value.toISOString() : String(value)),
  );
}

export const iso = isoWith("postgres_fact_invalid", "PostgreSQL timestamp is invalid");

export function channelRequest(input: { requestId: string; spaceId: string; channelId: string }) {
  return {
    requestId: bounded(input.requestId, "requestId", 200),
    spaceId: bounded(input.spaceId, "spaceId"),
    channelId: bounded(input.channelId, "channelId"),
  };
}

export interface MessageMoveCommandBase extends ChannelScopedCommand {
  messageId: string; actorSnapshot?: Record<string, unknown>; movedAt?: string;
}

export function parsePlacementTargetIds(
  input: { afterMessageId?: string; underMessageId?: string }, requireOne: boolean,
): { afterMessageId?: string; underMessageId?: string } {
  const afterMessageId = input.afterMessageId === undefined ? undefined : bounded(input.afterMessageId, "afterMessageId");
  const underMessageId = input.underMessageId === undefined ? undefined : bounded(input.underMessageId, "underMessageId");
  if (afterMessageId !== undefined && underMessageId !== undefined) {
    throw new MessageAuthorityError("invalid_command", 400, "afterMessageId and underMessageId cannot both be set");
  }
  if (requireOne && afterMessageId === undefined && underMessageId === undefined) {
    throw new MessageAuthorityError("invalid_command", 400, "Exactly one of afterMessageId or underMessageId is required");
  }
  return { afterMessageId, underMessageId };
}

export function messageScope(input: {
  requestId: string; spaceId: string; channelId: string; principal: MessagePrincipal;
}): { requestId: string; spaceId: string; channelId: string; principal: MessagePrincipal } {
  if (input.principal.kind !== "user" && input.principal.kind !== "agent") {
    throw new MessageAuthorityError("invalid_principal", 400, "principal is invalid");
  }
  return {
    ...channelRequest(input),
    principal: compact({
      kind: input.principal.kind,
      id: bounded(input.principal.id, "principal.id"),
      writeProof: input.principal.kind === "agent" ? input.principal.writeProof : undefined,
    }),
  };
}

export function messageIdentity(input: Parameters<typeof messageScope>[0] & { messageId: string }) {
  return { ...messageScope(input), messageId: bounded(input.messageId, "messageId") };
}

export function requireMessageUpdate(rows: readonly QueryResultRow[]): void {
  requireRow(rows, () => new MessageAuthorityError("message_version_conflict", 409, "Message version changed"));
}

export function resolveMutationAccess(input: { family?: MessageMutationFamily; access?: MessageMutationAccess }): MessageMutationAccess {
  return input.family !== undefined ? MESSAGE_MUTATION_ACCESS[input.family] : (input.access ?? "author");
}

export async function readObservedHead(
  transaction: DatabaseTransaction, name: string, spaceId: string, channelId: string,
): Promise<number> {
  const [row] = await transaction.query<QueryResultRow & { sequence: string | number }>({
    name,
    text: `SELECT COALESCE(MAX(timeline_sequence), 0) AS sequence FROM data.messages WHERE space_id = $1 AND channel_id = $2`,
    values: [spaceId, channelId], maxRows: 1,
  });
  return Number(row?.sequence ?? 0);
}

/** Validates and extracts the canonical `data.message_attachment_refs` row fields from a sealed attachment view. */
export function parseSealedAttachment(attachment: Record<string, unknown>) {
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
    presentation_residual_json: Object.keys(presentationResidual).length > 0 ? presentationResidual : null,
  };
}

export async function activeAppendPrincipal(transaction: DatabaseTransaction,
  input: Parameters<typeof effectiveAppendPrincipal>[1]) {
  const authorized = await effectiveAppendPrincipal(transaction, input, "message_active_command_preflight");
  await messageChannelCapability(transaction, { ...input, principal: authorized.principal },
    "message_active_command_preflight");
  return authorized;
}

type MessageMutation = ReturnType<typeof messageMutation>;

/**
 * Puts the next version of annotation `annotationId` into a message's
 * annotation `collection` (replacing the entry at `index`, if any) and stores it.
 */
export async function putMessageAnnotation(transaction: DatabaseTransaction, name: string, input: {
  spaceId: string; channelId: string; messageId: string; annotationId: string; namespace: string;
  collection: Record<string, unknown>[]; index: number;
  authorUserId: string; authorLabel: string; payload: unknown; now: string;
}) {
  const { spaceId, channelId, messageId, annotationId, namespace, collection, index, now } = input;
  const previous = index >= 0 ? collection[index] : undefined;
  const annotation = {
    id: annotationId, namespace, target: { kind: "message", messageId },
    authorUserId: input.authorUserId, authorLabel: input.authorLabel, payload: input.payload,
    version: previous ? Number(previous.version ?? 0) + 1 : 1,
    createdAt: previous?.createdAt ?? now, updatedAt: now,
  };
  if (index >= 0) collection[index] = annotation;
  else collection.push(annotation);
  await transaction.query({
    name,
    text: `INSERT INTO data.message_annotations
      (space_id, annotation_id, channel_id, message_id, namespace, target_kind,
       payload_json, author_user_id, author_label, version, created_at, updated_at)
      VALUES ($1,$2,$3,$4,$5,'message',$6::jsonb,$7,$8,$9,$10,$11)
      ON CONFLICT (space_id, annotation_id) DO UPDATE SET namespace = EXCLUDED.namespace,
        payload_json = EXCLUDED.payload_json, author_label = EXCLUDED.author_label,
        version = EXCLUDED.version, updated_at = EXCLUDED.updated_at`,
    values: [spaceId, annotationId, channelId, messageId, namespace, JSON.stringify(input.payload),
      input.authorUserId, input.authorLabel, annotation.version, annotation.createdAt, now],
    maxRows: 0,
  });
  return annotation;
}

/**
 * Stores a message's changed `column` collection at `entityVersion`, failing
 * when the message moved past `expectedVersion`. `invocationInputVersion` is
 * the SQL its invocation input version becomes, or null to leave it.
 */
export async function writeMessageCollection(transaction: DatabaseTransaction, name: string, input: {
  spaceId: string; channelId: string; messageId: string;
  column: "reactions_json" | "annotations_json" | "attachments_json"; invocationInputVersion: string | null;
  collection: Record<string, unknown>[]; entityVersion: number; expectedVersion: number; now: string;
}): Promise<void> {
  const invocation = input.invocationInputVersion === null ? ""
    : ` invocation_input_version = ${input.invocationInputVersion},`;
  const updated = await transaction.query({
    name,
    text: `WITH updated AS (
          UPDATE data.messages SET ${input.column} = $4::jsonb, entity_version = $5,${invocation}
            updated_at = $6 WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
            AND entity_version = $7 RETURNING space_id, channel_id, message_id, container_kind
        ), doc_block AS (
          UPDATE data.channel_document_blocks b
          SET ${input.column === "attachments_json" ? "attachments_json = $4::jsonb," : ""}
              entity_version = $5, updated_at = GREATEST(b.updated_at, $6::timestamptz)
          FROM updated
          WHERE b.space_id = updated.space_id AND b.channel_id = updated.channel_id
            AND b.block_id = updated.message_id AND updated.container_kind = 'channel'
        ) SELECT message_id FROM updated`,
    values: [input.spaceId, input.channelId, input.messageId, JSON.stringify(input.collection),
      input.entityVersion, input.now, input.expectedVersion], maxRows: 1,
  });
  requireMessageUpdate(updated);
}

/** A command that changes one message at the entity version its caller saw. */
export function messageMutation(input: PostgresMessageMutationBase) {
  return {
    ...messageScope(input),
    commandId: bounded(input.commandId, "commandId"),
    messageId: bounded(input.messageId, "messageId"),
    expectedVersion: positive(input.expectedEntityVersion, "expectedEntityVersion"),
    requestDigest: digest(input.requestDigest, "requestDigest"),
  };
}

/** The message a Run is handling is the source of its newest unfinished
 *  execution in its own Channel. A Run that is between turns has none, and the
 *  link then names only the Channel. */
async function agentRunOrigin(
  transaction: DatabaseTransaction, runId: string, channelId: string,
): Promise<{ channelId: string; runId: string; messageId?: string }> {
  const source = (await transaction.query<QueryResultRow & { source_message_id: string }>({
    name: "message_append_run_origin_v1",
    text: `SELECT source_message_id FROM data.agent_message_executions
      WHERE run_id=$1 AND channel_id=$2 AND state IN ('accepted','running')
      ORDER BY source_sequence DESC LIMIT 1`,
    values: [runId, channelId], maxRows: 1,
  }))[0];
  return { channelId, runId, ...(source ? { messageId: source.source_message_id } : {}) };
}

export function parseAgentRunProof(
  principal: MessagePrincipal,
  runProof: NonNullable<AppendPostgresMessage["runProof"]>,
): { runId: string; executionKey: string; instanceId: string } {
  if (principal.kind !== "agent") throw new MessageAuthorityError(
    "invalid_run_proof", 403, "Only an Agent may present an Agent Run proof",
  );
  return {
    runId: bounded(runProof.runId, "runProof.runId"),
    executionKey: bounded(runProof.executionKey, "runProof.executionKey"),
    instanceId: bounded(runProof.instanceId, "runProof.instanceId"),
  };
}

export async function effectiveAppendPrincipal(
  transaction: DatabaseTransaction,
  input: { spaceId: string; channelId: string; principal: MessagePrincipal; runProof?: AppendPostgresMessage["runProof"] },
  /** "message_append" when this transaction goes on to write the Channel. */
  capability: "message_active_command_preflight" | "message_active_command" | "message_append" = "message_active_command",
): Promise<{
  principal: MessagePrincipal;
  agentRunIdentity?: PostgresMessageAgentRunIdentity;
  /** The Human who owns the proven Run, read from the Run itself. */
  runOwnerUserId?: string;
}> {
  if (!input.runProof) return { principal: input.principal };
  const proof = parseAgentRunProof(input.principal, input.runProof);
  const hold = capability !== "message_active_command_preflight";
  const readRun = (lock = false) => transaction.query<AppendRunRow>({
    name: "message_append_run_proof_v3",
    text: `SELECT r.owner_user_id,r.channel_id,r.status AS run_status,
      r.metadata_json,i.status AS instance_status,i.channel_id AS instance_channel_id,
      i.channel_instance_id,i.presentation_json FROM data.runs r JOIN data.instances i
        ON i.run_id=r.run_id WHERE r.run_id=$1 AND i.instance_id=$2 LIMIT 1${lock ? " FOR SHARE OF r" : ""}`,
    values: [proof.runId, proof.instanceId], maxRows: 1,
  });
  let [run] = await readRun();
  if (hold && run) {
    await lockAgentRunChannels(transaction, run.channel_id, input.channelId);
    const [locked] = await readRun(true);
    if (locked?.channel_id !== run.channel_id) {
      throw new MessageAuthorityError("agent_run_forbidden", 403, "Agent Run Channel changed", false, "channel_changed");
    }
    run = locked;
  }
  const metadata = run?.metadata_json ?? {};
  // A transport disconnect changes presence, not this exact Run's authority.
  // Terminal Runs, replacement bindings and explicit lifecycle fences still deny.
  const forbiddenReason = agentRunForbiddenReason({
    run: run ? { runStatus: run.run_status, channelId: run.channel_id, instanceChannelId: run.instance_channel_id, metadata } : undefined,
    agentId: input.principal.id, proof,
  });
  if (!run || forbiddenReason) {
    throw new MessageAuthorityError(
      "agent_run_forbidden", 403, "Message requires its exact active Agent Run", false, forbiddenReason ?? "run_missing",
    );
  }
  const admission = await requireRunRegistrationAccess(transaction, {
    runId: proof.runId, channelId: run.channel_id,
    phase: run.run_status === "starting" ? "admission" : "continuation", lock: hold ? "hold" : "none",
    error: (code, status) => new MessageAuthorityError(code, status, "Registration no longer authorizes this Run"),
  });
  const agentRunIdentity: PostgresMessageAgentRunIdentity = compact({
    registration: { ownerUserId: admission.key.ownerUserId, machineId: admission.key.machineId, harness: admission.key.harness },
    runId: proof.runId, instanceId: proof.instanceId, channelId: run.instance_channel_id,
    channelInstanceId: assertValidChannelInstanceId(run.channel_instance_id),
    repository: typeof metadata.remoteRepo === "string" ? repoSummonReference(metadata.remoteRepo) : undefined,
    presentation: isPlainRecord(run.presentation_json) && Object.keys(run.presentation_json).length > 0 ? run.presentation_json : undefined,
  });
  if (run.channel_id !== input.channelId) {
    await requireAgentChannelAccess(transaction, {
      spaceId: input.spaceId, channelId: input.channelId, agentId: input.principal.id, runProof: proof, capability,
    });
    agentRunIdentity.origin = await agentRunOrigin(transaction, proof.runId, run.channel_id);
  }
  return { principal: input.principal, agentRunIdentity, runOwnerUserId: bounded(run.owner_user_id, "run.ownerUserId") };
}

/**
 * `author` changes what a message says or carries, so only its author (or a
 * Space owner/admin) may; `participant` adds a participant's own response, such
 * as a reaction, which anyone who may act in the Channel may do; `coedit` lets
 * any Human or Agent with Channel write access edit Human- or Agent-authored
 * prose blocks while keeping system/app/non-prose blocks fail-closed; and
 * `coedit_or_admin` applies the same collaborative prose rule for recall/delete
 * while preserving Space owner/admin moderation on non-prose blocks.
 */
export type MessageMutationAccess = "author" | "participant" | "coedit" | "coedit_or_admin";

export type MessageEditFamily =
  | "edit-message"
  | "message-rich-reply-app-metadata"
  | "work-activity-update"
  | "system-notice-update"
  | "github-fact-update"
  | "app-fact-update";

export type MessageMutationFamily =
  | MessageEditFamily
  | "message-attachment"
  | "block-undo"
  | "message-reaction"
  | "recall-message"
  | "delete-message"
  | "message-annotation"
  | "document-comment-annotation";

/**
 * Single exhaustive policy table mapping every message mutation family to its
 * access class, grouped by what part of the block is modified. There is no
 * default fallback: adding a new family without classifying it fails compilation.
 *
 * - Block content (`edit-message`, `message-attachment`, `block-undo`): `coedit`
 * - Participant response / document comments / Hub-validated app facts (`message-reaction`, `document-comment-annotation`, `github-fact-update`, `app-fact-update`): `participant`
 * - Collaborative removal (`recall-message`, `delete-message`): `coedit_or_admin`
 * - Receipt / author-owned metadata (`message-annotation`, `message-rich-reply-app-metadata`, `work-activity-update`): `author`
 */
export const MESSAGE_MUTATION_ACCESS: Record<MessageMutationFamily, MessageMutationAccess> = {
  "edit-message": "coedit",
  "message-attachment": "coedit",
  "block-undo": "coedit",
  "message-reaction": "participant",
  "document-comment-annotation": "participant",
  "github-fact-update": "participant",
  "app-fact-update": "participant",
  "recall-message": "coedit_or_admin",
  "delete-message": "coedit_or_admin",
  "message-annotation": "author",
  "message-rich-reply-app-metadata": "author",
  "work-activity-update": "author",
  "system-notice-update": "author",
};

export function preparedDigests(prepared: PreparedPostgresMessageRecord) {
  return {
    bodyHash: digest(prepared.bodyHash, "prepared.bodyHash"),
    recordDigest: digest(prepared.recordDigest, "prepared.recordDigest"),
    senderSnapshotDigest: digest(prepared.senderSnapshotDigest, "prepared.senderSnapshotDigest"),
  };
}

export function recordMessageBlockRevision(
  transaction: DatabaseTransaction,
  mutation: { spaceId: string; channelId: string; messageId: string; expectedVersion: number; principal: MessagePrincipal },
  candidate: MutableMessageRow,
  input: {
    entityVersion: number; kind: "edit" | "recall" | "delete" | "restore";
    previousBody: string | null; nextBody: string | null;
    nextPayloadBundleBase64: string | null; nextContentHash: string;
    sourceExecutionId?: string | null; basedOnRevision?: number | null;
    coalesceWindowMs?: number; now: string;
  },
) {
  const previousAuthorKind: BlockActorRef["kind"] =
    candidate.author_kind === "agent" || candidate.author_kind === "app" ||
    candidate.author_kind === "system" ? candidate.author_kind : "user";
  return recordBlockRevisionMutation(transaction, compact({
    spaceId: mutation.spaceId, blockId: mutation.messageId, sourceContainerId: mutation.channelId,
    previousVersion: mutation.expectedVersion, nextVersion: input.entityVersion, kind: input.kind,
    previousAuthor: { kind: previousAuthorKind, id: candidate.author_id },
    previousCreatedAt: iso(candidate.sent_at) ?? input.now,
    previousSnapshot: { body: input.previousBody, payloadBundleBase64: candidate.payload_bundle_base64, contentHash: candidate.content_hash },
    nextSnapshot: { body: input.nextBody, payloadBundleBase64: input.nextPayloadBundleBase64, contentHash: input.nextContentHash },
    actor: { kind: mutation.principal.kind, id: mutation.principal.id },
    sourceExecutionId: input.sourceExecutionId ?? null, basedOnRevision: input.basedOnRevision ?? null,
    blockKind: candidate.block_kind ?? null, occurredAt: input.now, coalesceWindowMs: input.coalesceWindowMs,
  }));
}

export function assertRecallUndoAuthor(row: MutableMessageRow, principal: MessagePrincipal): void {
  if (row.recalled_at !== null && (row.author_kind !== principal.kind || row.author_id !== principal.id)) {
    throw new MessageAuthorityError("forbidden", 403, "Only the original author can undo a recalled block");
  }
}

export async function requireBlockHomeWriteCapability(
  transaction: DatabaseTransaction, spaceId: string, channelId: string,
  candidate: { home_container_id?: string | null; channel_id: string },
  principal: MessagePrincipal, capability: ChannelCapability = "message_active_command",
): Promise<string> {
  const homeContainerId = typeof candidate.home_container_id === "string" && candidate.home_container_id.length > 0
    ? candidate.home_container_id : candidate.channel_id;
  if (homeContainerId !== channelId) {
    await requireChannelCapability(transaction, {
      spaceId, channelId: homeContainerId, principal, capability,
      error: () => new MessageAuthorityError("forbidden", 403, "Principal lacks write permission on block home container"),
    });
  }
  return homeContainerId;
}

async function requireMutableChannelGrant(
  transaction: DatabaseTransaction,
  input: { spaceId: string; channelId: string; principal: MessagePrincipal },
  lock: boolean,
): Promise<ChannelCapabilityGrant> {
  if (lock && input.principal.kind === "agent") {
    if (!input.principal.writeProof) throw new MessageAuthorityError("agent_run_proof_required", 403, "Agent write needs a current Run");
    await requireAgentChannelAccess(transaction, {
      spaceId: input.spaceId, channelId: input.channelId, agentId: input.principal.id,
      runProof: input.principal.writeProof, capability: "message_active_command",
    });
  }
  return messageChannelCapability(transaction, input, lock ? "message_active_command" : "message_active_command_preflight");
}

function makeSpaceAdminChecker(
  transaction: DatabaseTransaction, spaceId: string, principal: MessagePrincipal,
): () => Promise<boolean> {
  let cached: boolean | undefined;
  return async () => {
    if (cached !== undefined) return cached;
    const admins = await transaction.query({
      name: "message_mutation_admin_v1",
      text: `SELECT user_id FROM data.space_members WHERE space_id = $1 AND user_id = $2
        AND role IN ('owner','admin') LIMIT 1`,
      values: [spaceId, principal.id], maxRows: 1,
    });
    return (cached = Boolean(admins[0]));
  };
}

async function authorizeMutableMessageRow(
  message: MutableMessageRow, principal: MessagePrincipal, access: MessageMutationAccess,
  checkSpaceAdmin: () => Promise<boolean>,
): Promise<MutableMessageRow> {
  if (access === "participant") return message;
  if (principal.kind === "user" && isHumanReadOnlyBlockKind(message.message_kind)) {
    throw new MessageAuthorityError("message_not_editable", 409, "This system guide is read-only");
  }
  if (message.author_kind === principal.kind && message.author_id === principal.id) return message;
  const isProse = (message.author_kind === "user" || message.author_kind === "agent") && message.message_kind === "xmatrix.message.text";
  const isActor = principal.kind === "user" || principal.kind === "agent";
  if (access === "coedit") {
    if (!isActor) throw new MessageAuthorityError("forbidden", 403, "Principal cannot mutate this message");
    if (isProse) return message;
    throw new MessageAuthorityError("message_not_editable", 409, "System and app blocks cannot be edited collaboratively");
  }
  if (access === "coedit_or_admin" && ((isActor && isProse) || (principal.kind === "user" && isDismissibleProblemMessageKind(message.message_kind)))) {
    return message;
  }
  if (principal.kind === "user" && await checkSpaceAdmin()) return message;
  if (access === "coedit_or_admin") {
    throw new MessageAuthorityError("message_not_editable", 409, "System and app blocks cannot be removed collaboratively");
  }
  throw new MessageAuthorityError("forbidden", 403, "Principal cannot mutate this message");
}

const MUTABLE_DOCUMENT_COLUMNS_SQL = `,
        (SELECT b.crdt_state FROM data.channel_document_blocks b
          WHERE b.space_id=m.space_id AND b.channel_id=m.channel_id AND b.block_id=m.message_id
            AND b.archived_at IS NULL) AS crdt_state,
        EXISTS (SELECT 1 FROM data.document_comments c WHERE c.space_id=m.space_id
          AND c.channel_id=m.channel_id AND (c.anchor_block_id=m.message_id OR c.cross_source)) AS has_document_comments`;

export async function mutableMessage(
  transaction: DatabaseTransaction,
  input: { spaceId: string; channelId: string; messageId: string; principal: MessagePrincipal },
  lock: boolean, access: MessageMutationAccess, includeDeleted = false, loadDocument = false,
): Promise<MutableMessageRow> {
  const channel = await requireMutableChannelGrant(transaction, input, lock);
  const stored = requireRow(await transaction.query<MutableMessageRow>({
    name: lock ? "message_mutation_candidate_lock_v1" : loadDocument ? "message_mutation_document_read_v1" : includeDeleted
      ? "message_mutation_candidate_read_deleted_v1" : "message_mutation_candidate_read_v1",
    text: `SELECT m.*${lock || loadDocument ? MUTABLE_DOCUMENT_COLUMNS_SQL : ""}
      FROM data.messages m WHERE m.space_id = $1 AND m.channel_id = $2
      AND m.message_id = $3 ${includeDeleted && !lock ? "" : "AND m.deleted_at IS NULL"} LIMIT 1${lock ? " FOR UPDATE" : ""}`,
    values: [input.spaceId, input.channelId, input.messageId], maxRows: 1,
  }), () => new MessageAuthorityError("message_not_found", 404, "Message not found"));
  return authorizeMutableMessageRow(
    { ...stored, channel_mode: channel.mode }, input.principal, access,
    makeSpaceAdminChecker(transaction, input.spaceId, input.principal),
  );
}

/** Batched counterpart of `mutableMessage` for multi-block document patches. */
export async function mutableMessagesBatch(
  transaction: DatabaseTransaction,
  input: {
    spaceId: string; channelId: string;
    entries: readonly { messageId: string; access: MessageMutationAccess }[];
    principal: MessagePrincipal;
  },
  lock: boolean,
): Promise<Map<string, MutableMessageRow>> {
  const out = new Map<string, MutableMessageRow>();
  if (input.entries.length === 0) return out;
  const channel = await requireMutableChannelGrant(transaction, input, lock);
  const sortedIds = [...new Set(input.entries.map((entry) => entry.messageId))].sort((a, b) => a.localeCompare(b));
  const rows = await transaction.query<MutableMessageRow>({
    name: lock ? "message_mutation_candidates_lock_v1" : "message_mutation_candidates_read_v1",
    text: `SELECT m.*${lock ? MUTABLE_DOCUMENT_COLUMNS_SQL : ""}
      FROM data.messages m WHERE m.space_id = $1 AND m.channel_id = $2
      AND m.message_id = ANY($3::text[]) AND m.deleted_at IS NULL
      ORDER BY m.message_id${lock ? " FOR UPDATE" : ""}`,
    values: [input.spaceId, input.channelId, sortedIds], maxRows: sortedIds.length,
  });
  const byId = new Map(rows.map((row) => [String(row.message_id), row]));
  const checkSpaceAdmin = makeSpaceAdminChecker(transaction, input.spaceId, input.principal);
  for (const entry of input.entries) {
    const stored = byId.get(entry.messageId);
    if (!stored) throw new MessageAuthorityError("message_not_found", 404, "Message not found");
    out.set(entry.messageId, await authorizeMutableMessageRow(
      { ...stored, channel_mode: channel.mode }, input.principal, entry.access, checkSpaceAdmin,
    ));
  }
  return out;
}

export function mutationReplay(
  transaction: DatabaseTransaction,
  input: { spaceId: string; commandId: string; commandKind: string; requestDigest: string },
  name = "message_mutation_idempotency_read_v1",
): Promise<Record<string, unknown> | null> {
  return readSpaceCommandReplay(transaction, name, input,
    () => new MessageAuthorityError("idempotency_conflict", 409, "Command id was reused"),
    { ignoreExpiry: true });
}

async function requireRowUpdated(updated: Promise<boolean>): Promise<void> {
  if (!(await updated)) requireMessageUpdate([]);
}

export function applyMessageEditRowUpdate(
  transaction: DatabaseTransaction, input: Omit<Parameters<typeof runMessageEditRowUpdate>[1], "previewJson">,
): Promise<void> {
  return requireRowUpdated(runMessageEditRowUpdate(transaction, { ...input, previewJson: storedMessagePreview(input.prepared.preview) }));
}

export function applyMessageTombstoneRowUpdate(
  transaction: DatabaseTransaction, input: Parameters<typeof runMessageTombstoneRowUpdate>[1],
): Promise<void> {
  return requireRowUpdated(runMessageTombstoneRowUpdate(transaction, input));
}

export function applyMessageRestoreRowUpdate(
  transaction: DatabaseTransaction, input: Omit<Parameters<typeof runMessageRestoreRowUpdate>[1], "previewJson">,
): Promise<void> {
  return requireRowUpdated(runMessageRestoreRowUpdate(transaction, { ...input, previewJson: storedMessagePreview(input.prepared.preview) }));
}

export function optionalMutationLiveRouting(
  transaction: DatabaseTransaction, spaceId: string, channelId: string,
  principal: MessagePrincipal, includeLiveRouting: boolean | undefined,
): Promise<MessageLiveRouting | undefined> {
  return includeLiveRouting === true
    ? messageLiveRouting(transaction, spaceId, channelId, [], principal.kind === "user" ? principal.id : undefined, { optionalOnEmptyRow: true })
    : Promise.resolve(undefined);
}

const MUTATION_FINALIZE_BASE_CTES = `ledger AS (
    INSERT INTO data.message_mutations (${MESSAGE_MUTATIONS_COLS}) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9)
  ), outbox AS (
    INSERT INTO data.outbox (${MESSAGE_OUTBOX_COLS})
    VALUES ($10,$1,'message','message',$3,$4,$11::jsonb,'pending',0,$9,NULL,$9,$9)
  )`;

export async function finalizeMutation(
  transaction: DatabaseTransaction,
  input: {
    spaceId: string; channelId: string; messageId: string; commandId: string; commandKind: string;
    requestDigest: string; entityVersion: number;
    mutationKind: "edit" | "recall" | "delete" | "reaction" | "annotation" | "attachment";
    mutation: Record<string, unknown>;
    principal: MessagePrincipal | { kind: "system"; id: string };
    result: Record<string, unknown>; now: string; bumpContentRevision?: boolean;
  },
): Promise<number | undefined> {
  await normalizeMessageCreateEvent(transaction, input);
  const values = [
    input.spaceId, input.channelId, input.messageId, input.entityVersion,
    input.mutationKind, JSON.stringify(input.mutation), input.principal.kind, input.principal.id,
    input.now, `message:${input.spaceId}:${input.messageId}:${input.entityVersion}`,
    JSON.stringify(input.result), input.commandId, input.commandKind,
    input.requestDigest, new Date(Date.parse(input.now) + IDEMPOTENCY_TTL_MS).toISOString(),
  ];
  if (input.bumpContentRevision === false) {
    await transaction.query({
      name: "message_mutation_finalize_no_bump_v1",
      text: `WITH ${MUTATION_FINALIZE_BASE_CTES}
        INSERT INTO data.idempotency_keys (${MESSAGE_IDEMPOTENCY_COLS})
        VALUES ($1,$12,$13,$14,$11::jsonb,NULL,$9,$15)`,
      values, maxRows: 0,
    });
    return undefined;
  }
  const [row] = await transaction.query<{ content_revision: string | number }>({
    name: "message_mutation_finalize_v1",
    text: `WITH ${MUTATION_FINALIZE_BASE_CTES}, ${advanceChannelContentRevisionCte("$1", "$2", "$9")}, replay AS (
        INSERT INTO data.idempotency_keys (${MESSAGE_IDEMPOTENCY_COLS})
        SELECT $1,$12,$13,$14, $11::jsonb || jsonb_build_object('contentRevision', rev.content_revision), NULL,$9,$15 FROM rev
      ) SELECT content_revision FROM rev`,
    values, maxRows: 1,
  });
  return parseContentRevision(row?.content_revision);
}

function liveRecipientsQuerySql(spaceParam: string, channelParam: string): string {
  return `SELECT recipient.user_id, COUNT(*) OVER () AS recipient_count FROM (
        SELECT DISTINCT m.user_id FROM data.space_members m JOIN data.channels c
          ON c.space_id = m.space_id
        WHERE c.space_id = ${spaceParam} AND c.channel_id = ${channelParam}
          AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c",
            principalKindSql: "'user'", principalIdSql: "m.user_id" })}
      ) recipient ORDER BY recipient.user_id LIMIT 10000`;
}

function liveAudienceCtesSql(spaceParam: string, channelParam: string): string {
  return `recipients AS MATERIALIZED (${liveRecipientsQuerySql(spaceParam, channelParam)}),
      owners AS (
        SELECT DISTINCT r.owner_user_id FROM data.runs r
        WHERE r.channel_id = ${channelParam} AND r.status IN (${ACTIVE_RUN_STATUS_SQL})
        ORDER BY r.owner_user_id LIMIT 513
      )`;
}

const LIVE_AUDIENCE_COLUMNS_SQL = `
        COALESCE((SELECT MAX(recipient_count) FROM recipients), 0) AS recipient_count,
        COALESCE((SELECT jsonb_agg(user_id ORDER BY user_id) FROM recipients), '[]'::jsonb) AS recipient_user_ids,
        COALESCE((SELECT jsonb_agg(owner_user_id ORDER BY owner_user_id) FROM owners), '[]'::jsonb) AS instance_owner_user_ids`;

export async function liveRecipientUserIds(
  transaction: DatabaseTransaction, spaceId: string, channelId: string,
): Promise<string[]> {
  const recipients = await transaction.query<QueryResultRow & { user_id: string; recipient_count: string | number }>({
    name: "message_live_routing_recipients_v4",
    text: liveRecipientsQuerySql("$1", "$2"),
    values: [spaceId, channelId], maxRows: 10_000,
  });
  if (Number(recipients[0]?.recipient_count ?? 0) > 10_000) {
    throw new MessageAuthorityError("live_recipient_limit_exceeded", 503, "Live recipients exceed 10000");
  }
  return recipients.map((row) => row.user_id);
}

function parseLiveAudienceRow(row: QueryResultRow | undefined): ChannelLiveAudience {
  if (Number(row?.recipient_count ?? 0) > 10_000) {
    throw new MessageAuthorityError("live_recipient_limit_exceeded", 503, "Live recipients exceed 10000");
  }
  const strList = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);
  const recipientUserIds = strList(row?.recipient_user_ids);
  const instanceOwnerUserIds = strList(row?.instance_owner_user_ids);
  if (instanceOwnerUserIds.length > 512) {
    throw new MessageAuthorityError("live_recipient_limit_exceeded", 503, "Active Run owners exceed 512");
  }
  return { recipientUserIds, instanceOwnerUserIds };
}

export async function liveChannelAudience(
  transaction: DatabaseTransaction, spaceId: string, channelId: string,
): Promise<ChannelLiveAudience> {
  const [row] = await transaction.query<QueryResultRow>({
    name: "message_live_audience_v1",
    text: `WITH ${liveAudienceCtesSql("$1", "$2")} SELECT ${LIVE_AUDIENCE_COLUMNS_SQL}`,
    values: [spaceId, channelId], maxRows: 1,
  });
  return parseLiveAudienceRow(row);
}

export async function messageLiveRouting(
  transaction: DatabaseTransaction, spaceId: string, channelId: string,
  attention: readonly { subject_id: string; kind: string }[], holderUserId?: string,
): Promise<MessageLiveRouting>;
export async function messageLiveRouting(
  transaction: DatabaseTransaction, spaceId: string, channelId: string,
  attention: readonly { subject_id: string; kind: string }[], holderUserId: string | undefined,
  options: { optionalOnEmptyRow: true },
): Promise<MessageLiveRouting | undefined>;
export async function messageLiveRouting(
  transaction: DatabaseTransaction, spaceId: string, channelId: string,
  attention: readonly { subject_id: string; kind: string }[], holderUserId?: string,
  options?: { optionalOnEmptyRow?: boolean },
): Promise<MessageLiveRouting | undefined> {
  const [row] = await transaction.query<QueryResultRow>({
    name: "message_live_routing_v1",
    text: `WITH ${liveAudienceCtesSql("$1", "$2")}, summaries AS (
        SELECT subject.subject_id, ${attentionSummaryCols("a")}
        FROM unnest($3::text[]) subject(subject_id)
        JOIN recipients rec ON rec.user_id = substr(subject.subject_id, 6)
        JOIN data.message_attention a ON a.space_id=$1 AND a.channel_id=$2 AND a.subject_id=subject.subject_id
        WHERE (${declaredWaitStandsSql("a")} OR a.timeline_sequence>COALESCE((SELECT acknowledged_sequence FROM data.delivery_cursors cursor_row
          WHERE cursor_row.space_id=$1 AND cursor_row.channel_id=$2 AND cursor_row.subject_id=subject.subject_id), 0))
        GROUP BY subject.subject_id
      ), open_questions AS (
        SELECT r.request_ref, p.author_id AS asker_instance_id, p.ledger_json->'requests'->r.request_id->>'text' AS text
        FROM data.norn_requests r
        JOIN data.norn_programs p ON p.space_id = r.space_id AND p.program_id = r.program_id
        WHERE $4::text IS NOT NULL AND EXISTS (SELECT 1 FROM owners)
          AND r.space_id = $1 AND r.channel_id = $2 AND r.holder_user_id = $4
          AND r.settled_at IS NULL AND p.author_kind = 'agent' AND p.program_id LIKE 'norn-ask:%'
        ORDER BY r.created_at DESC LIMIT 20
      )
      SELECT ${LIVE_AUDIENCE_COLUMNS_SQL},
        COALESCE((SELECT jsonb_agg(jsonb_build_object(
          'subject_id', s.subject_id, 'unread_count', s.unread_count, 'message_id', s.message_id,
          'kind', s.kind, 'timeline_sequence', s.timeline_sequence, 'created_at', s.created_at, 'kinds', s.kinds
        )) FROM summaries s), '[]'::jsonb) AS attention_summaries,
        COALESCE((SELECT jsonb_agg(jsonb_build_object(
          'request_ref', q.request_ref, 'asker_instance_id', q.asker_instance_id, 'text', q.text
        )) FROM open_questions q), '[]'::jsonb) AS open_questions`,
    values: [spaceId, channelId, attention.map((item) => item.subject_id), holderUserId ?? null], maxRows: 1,
  });
  if (!row && options?.optionalOnEmptyRow) return undefined;
  const { recipientUserIds, instanceOwnerUserIds } = parseLiveAudienceRow(row);
  const recipientSet = new Set(recipientUserIds);
  const notifications = new Map<string, Record<string, unknown>>();
  const summaries = new Map((Array.isArray(row?.attention_summaries) ? row.attention_summaries : []).map((summary: QueryResultRow) => [
    String(summary.subject_id), serializeAttentionSummary(channelId, summary, (value) => iso(value) ?? String(value)),
  ]));
  for (const item of attention) {
    const userId = item.subject_id.slice("user:".length);
    if (!recipientSet.has(userId)) continue;
    notifications.set(userId, { userId, notification: compact({ reason: item.kind, attention: summaries.get(item.subject_id) }) });
  }
  let openQuestionsByInstance: Record<string, { requestRef: string; text: string }[]> | undefined;
  if (holderUserId && instanceOwnerUserIds.length > 0 && Array.isArray(row?.open_questions)) {
    openQuestionsByInstance = {};
    for (const q of row.open_questions) {
      const asker = optTrimmed(q?.asker_instance_id), requestRef = optTrimmed(q?.request_ref);
      if (!asker || !requestRef) continue;
      const list = (openQuestionsByInstance[asker] ??= []);
      if (list.length < 5) list.push({ requestRef, text: String(q.text ?? "").replace(/\s+/gu, " ").trim().slice(0, 120) });
    }
  }
  return compact({
    recipientUserIds, recipientNotifications: [...notifications.values()],
    instanceOwnerUserIds, openQuestionsByInstance,
  });
}

/** Who a live delivery about a Channel is for: its readers and the owners of its active Runs. */
export interface ChannelLiveAudience {
  recipientUserIds: string[];
  instanceOwnerUserIds: string[];
}

export interface MessageLiveRouting extends ChannelLiveAudience {
  recipientNotifications: Record<string, unknown>[];
  /** Open question cards waiting on the sending/editing Human, read in the same transaction when available. */
  openQuestionsByInstance?: Record<string, { requestRef: string; text: string }[]>;
}

export interface MessagePublishRow extends QueryResultRow {
  channel_id: string | null; accepted: boolean;
  result_json: Record<string, unknown> | null; sequence_confirmed: boolean;
}

export function publishedResult(
  admission: MessagePublishRow | undefined,
  billing: SpaceBillingPolicy,
  input: { billable: boolean; now: string },
): Record<string, unknown> {
  if (!admission) throw new MessageAuthorityError(
    "billing_admission_unavailable", 500, "Message billing admission is unavailable",
  );
  if (input.billable) {
    const { channel_id: _c, accepted: _a, result_json: _r, sequence_confirmed: _s, ...row } = admission;
    const rejection = billing.message.rejection(row, { now: input.now });
    if (rejection) throw new MessageAuthorityError(
      rejection.code, rejection.status, rejection.message, rejection.retryable ?? false,
    );
  }
  if (!admission.result_json) throw new MessageAuthorityError(
    "message_receipt_unavailable", 500, "Message receipt is unavailable",
  );
  const notice = input.billable ? billing.message.notice?.(admission) : null;
  return notice ? { ...admission.result_json, billingNotice: notice } : admission.result_json;
}

export function serializeMessage(row: MessageRow): Record<string, unknown> {
  return compact({
    ...serializeMessageRow(row, iso),
    payloadRef: row.payload_kind === "redacted" ? "" : row.payload_ref,
    tombstoneSender: row.tombstone_sender,
  });
}

export function serializeThreadSummary(row: ThreadSummaryRow): Record<string, unknown> {
  return {
    channelId: row.thread_channel_id, updatedAt: iso(row.thread_updated_at),
    replyCount: Number(row.reply_count), replies: row.reply_rows.map(serializeMessage),
  };
}

export interface MessageSearchCandidatesInput {
  requestId: string; spaceId: string; principal: MessagePrincipal;
  beforeRank?: string; channelId?: string;
  authorKind?: "user" | "agent"; authorId?: string; limit: number;
}

export interface MessageSearchCandidate {
  messageId: string; channelId: string; timelineSequence: number; entityVersion: number;
  searchRankSequence: string; authorKind: string; authorId: string;
  payloadBundleBase64: string | null; legacyBody: string | null;
  attachmentNames: string[]; sentAt: string;
}

export function attachmentNamesOf(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const name = item && typeof item === "object" ? (item as { name?: unknown }).name : undefined;
    return typeof name === "string" && name.trim() ? [name] : [];
  });
}

export interface MessageOutlineCandidatesInput {
  requestId: string; spaceId: string; channelId: string; principal: MessagePrincipal;
  resolvedPlacement?: SpacePlacement; limit?: number;
}

export interface MessageOutlineCandidate {
  messageId: string; timelineSequence: number; position: string | null;
  authorKind: string; messageKind: string;
  payloadBundleBase64: string | null; legacyBody: string | null;
}

export interface MessageHistoryInput {
  documentEndpoints?: readonly [string, string]; messageId?: string;
  requestId: string; spaceId: string; channelId: string; principal: MessagePrincipal;
  before?: string; beforeSequence?: number; afterSequence?: number;
  order?: "sequence" | "position";
  beforePosition?: string; beforeMessageId?: string; afterPosition?: string; afterMessageId?: string;
  limit?: number; expandFoldedTo?: number;
  authorKind?: "user" | "agent" | "app"; resolvedPlacement?: SpacePlacement;
}

export interface MessageHistoryPage {
  messages: Record<string, unknown>[]; hasMore: boolean; foldExpanded?: boolean;
  principalAckedSequence: number; principalFreshInkReadState?: ChannelFreshInkReadState;
  contentRevision: number; historyHeadSequence: number;
}

export type HistoryPageRow = QueryResultRow & {
  history_authorized: boolean | null; acknowledged_sequence: string | number | null;
  cursor_updated_at: Date | string | null; fresh_ink_seen_at: Date | string | null;
  fresh_ink_seen_blocks: unknown; content_revision: string | number | null;
  history_head_sequence: string | number | null; fold_expanded?: boolean | null;
  message_id: string | null; thread_channel_id: string | null;
  thread_updated_at: Date | string | null; reply_count: string | number | null;
  reply_rows: MessageRow[] | null;
};

/** A placement serves reads only while active on a shard; anything else is retryable unavailability. */
export function activeMessagePlacement(spaceId: string, placement: SpacePlacement): SpacePlacement {
  if (placement.spaceId !== spaceId || placement.state !== "active" || !placement.shardId) {
    throw new MessageAuthorityError("space_placement_unavailable", 503, "Space placement is unavailable", true);
  }
  return placement;
}

/** Who answered a link, as the committed reply shows them. The relay into the
 *  link's Channel is written under the link owner's authority, so it carries
 *  the replier's name and face, never their identity. An Agent replier also
 *  names its exact Instance, so live delivery of the relay can skip it: an
 *  Instance answering its own link must not get its answer back as a turn. */
export function replierPresentation(snapshot: Record<string, unknown>): {
  kind: "user" | "agent"; label: string; avatarUrl?: string; agentId?: string; instanceId?: string; registration?: AgentRegistrationKey;
} {
  const agent = snapshot.kind === "agent";
  const agentId = optTrimmed(snapshot.agentId);
  const instanceId = optTrimmed(snapshot.instanceId);
  return compact({
    registration: agent && snapshot.registration ? parseAgentRegistrationKey(snapshot.registration) : undefined,
    kind: (agent ? "agent" : "user") as "user" | "agent",
    label: optTrimmed(snapshot.label) ?? optTrimmed(snapshot.name) ?? optTrimmed(snapshot.agentName) ?? "Someone",
    avatarUrl: optTrimmed(snapshot.avatarUrl),
    agentId: agent && agentId && instanceId ? agentId : undefined,
    instanceId: agent && agentId && instanceId ? instanceId : undefined,
  });
}

export class PostgresMessageRepositoryCore {
  protected readonly placements: PostgresSpacePlacementDirectory;

  constructor(
    protected readonly database: AuthorityDatabase,
    protected readonly ownsRequestSession = false,
    protected readonly billing: SpaceBillingPolicy = spaceBilling,
  ) {
    this.placements = new PostgresSpacePlacementDirectory(database);
  }

  protected async placement(requestId: string, operation: string, spaceId: string, supplied?: PostgresMessagePlacement) {
    const unavailable = () => new MessageAuthorityError("space_placement_unavailable", 503, "Space placement is unavailable", true);
    if (supplied) {
      const suppliedSpaceId = bounded(supplied.spaceId, "placement.spaceId");
      const suppliedShardId = bounded(supplied.shardId, "placement.shardId");
      if (suppliedSpaceId !== spaceId || !Number.isSafeInteger(supplied.placementEpoch) || supplied.placementEpoch < 1) throw unavailable();
      return { spaceId, shardId: suppliedShardId, placementEpoch: supplied.placementEpoch, state: "active" as const, targetShardId: null };
    }
    const placement = await this.placements.resolve({ requestId, operation }, spaceId);
    if (placement.state !== "active" || !placement.shardId) throw unavailable();
    return placement;
  }

  protected async placementContext(
    requestId: string, operation: string, spaceId: string, supplied?: PostgresMessagePlacement, resolved?: SpacePlacement,
  ) {
    const p = resolved ? activeMessagePlacement(spaceId, resolved) : await this.placement(requestId, operation, spaceId, supplied);
    return { requestId, operation, placement: { spaceId, shardId: p.shardId, placementEpoch: p.placementEpoch } };
  }

  protected async inSpaceSingleRead<T>(
    requestId: string, operation: string, spaceId: string, work: (transaction: DatabaseTransaction) => Promise<T>,
    supplied?: PostgresMessagePlacement, resolved?: SpacePlacement,
  ): Promise<T> {
    return this.database.transaction({ ...(await this.placementContext(requestId, operation, spaceId, supplied, resolved)), statement: "single_read" }, work);
  }

  protected async inSpaceSingleReadStatements<T>(
    requestId: string, operation: string, spaceId: string, work: (transaction: DatabaseTransaction) => Promise<T>,
    supplied?: PostgresMessagePlacement,
  ): Promise<T> {
    return withSingleReadStatements(this.database, await this.placementContext(requestId, operation, spaceId, supplied), work);
  }

  protected async inSpace<T>(
    requestId: string, operation: string, spaceId: string,
    work: (transaction: DatabaseTransaction, placement: { spaceId: string; shardId: string; placementEpoch: number }) => Promise<T>,
    supplied?: PostgresMessagePlacement,
  ): Promise<T> {
    const context = await this.placementContext(requestId, operation, spaceId, supplied);
    return runControlCommand(this.database, { context }, (transaction) => work(transaction, context.placement));
  }

  protected async inSpaceCommitCheck<T>(
    requestId: string, operation: string, spaceId: string,
    write: (transaction: DatabaseTransaction, confirmWith: (query: DatabaseQuery) => void) => Promise<T>,
    supplied?: PostgresMessagePlacement,
  ): Promise<T> {
    return runControlCommitCheck(this.database, await this.placementContext(requestId, operation, spaceId, supplied), write);
  }

  /** Runs `work` inside a Space transaction after enforcing `capability` on the Channel. */
  protected withChannelAccess<T>(
    input: { requestId: string; spaceId: string; channelId: string; principal: MessagePrincipal },
    operation: string, capability: ChannelCapability,
    work: (transaction: DatabaseTransaction, scope: { spaceId: string; channelId: string; principal: MessagePrincipal }) => Promise<T>,
  ): Promise<T> {
    const scope = messageScope(input);
    return this.inSpace(scope.requestId, operation, scope.spaceId, async (transaction) => {
      await messageChannelCapability(transaction, scope, capability);
      return work(transaction, scope);
    });
  }

  /**
   * Runs `apply` on the message a mutation names, locked and still at the
   * version its caller saw, unless the same command already committed.
   */
  protected mutateMessage(mutation: MessageMutation, operation: string, commandKind: string,
    access: MessageMutationAccess,
    apply: (transaction: DatabaseTransaction, candidate: MutableMessageRow) => Promise<Record<string, unknown>>,
  ): Promise<Record<string, unknown>> {
    const { requestId, spaceId, channelId, messageId, principal, commandId, requestDigest } = mutation;
    return this.inSpace(requestId, operation, spaceId, async (transaction) => {
      const replay = await mutationReplay(transaction, { spaceId, commandId, commandKind, requestDigest });
      if (replay) return replay;
      const candidate = await mutableMessage(transaction, { spaceId, channelId, messageId, principal }, true, access);
      if (Number(candidate.entity_version) !== mutation.expectedVersion) throw new MessageAuthorityError(
        "message_version_conflict", 409, "Message version changed",
      );
      return apply(transaction, candidate);
    });
  }

}
