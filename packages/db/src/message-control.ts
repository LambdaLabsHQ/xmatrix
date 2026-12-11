import { retryTransactionBeforeCommit } from "./transaction-recovery.js";
import { recordMessageAskAtAppend } from "./message-asks.js";
import { authorizeDingTalkEffect, finishDingTalkEffect, type DingTalkEffectAuthority } from "./dingtalk-effect-authority.js";
import { agentRunForbiddenReason, lockAgentRunChannels, requireAgentChannelAccess } from "./agent-channel-access.js";
import type { QueryResultRow } from "pg";
import { resolveMessageAgentTargets } from "./message-agent-targets.js";
import { channelStopScope, fenceChannelRunsForStop } from "./channel-stop-fence.js";
import { declaredWaitStandsSql, messageIsSpeech, messageSpeechSql } from "./message-attention-wait.js";
import { requireRunRegistrationAccess } from "./agent-registration-run.js";
import { registrationAccess } from "./agent-registration-rows.js";
import { registrationResourcesWithinOwnerScope } from "./registration-repository-authority.js";
import { authorizeMessageInvocationSelections, bodyWithoutInvocationSelections, messageSummons } from "./message-invocation-selections.js";
import { ONBOARDING_MESSAGE_KIND, parseRegistrationResourceLimits, validateRegistrationAdmission, type AgentRegistrationKey, type ChannelMemberPresence, type MessageCommitReceipt } from "@xmatrix/protocol";
import { readChannelInstances, type AgentInstanceRecord } from "./channel-agent-presence.js";
import {
  ACTIVE_RUN_STATUS_SQL,
  defaultMessagePosition,
  isValidMessagePosition,
  parseAgentRegistrationKey,
  repoSummonReference,
  channelVisibilityScope,
  isReservedAnnotationNamespace,
  QUESTIONNAIRE_STATE_ANNOTATION_NAMESPACE,
  questionnaireStateOf,
  sha256Hex,
  SYSTEM_ANNOTATION_AUTHOR,
  type ChannelFreshInkReadState,
  type QuestionnaireState,
} from "@xmatrix/protocol";
import {
  serializeFreshInkCursorRow,
  upsertDeliveryCursorWithFreshInk,
  validateFreshInkAckInput,
} from "./fresh-ink-cursor.js";
import { atomicAttentionTargets, MAX_ATTENTION_TARGETS } from "./message-attention-targets.js";
import { resolveMessageWorkTarget, type ResolvedMessageWorkTarget } from "./message-work-target.js";

import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { commandFields } from "./command-fields.js";
import { readSpaceCommandReplay, storeSpaceCommandReplay } from "./command-replay.js";
import { checkedStoredIso } from "./stored-values.js";
import { writeOutbox } from "./outbox.js";
import {
  channelCapabilityCte,
  channelCapabilityPredicate,
  requireChannelCapability,
  requireAuthorizedChannel,
  type ChannelCapability,
  type ChannelCapabilityGrant,
} from "./channel-capability-policy.js";
import { spaceBilling, type SpaceBillingPolicy } from "@xmatrix/billing";
import { MessageAuthorityError } from "./message-authority-error.js";
import { storedMessagePreview, type MessagePreview } from "./message-preview.js";
import { PostgresSpacePlacementDirectory, type SpacePlacement } from "./placement.js";
import { hydrateHistoryAttachmentVersions } from "./message-history-attachments.js";
import { hydrateTombstoneSenders } from "./message-history-tombstone-senders.js";
import { serializeMessageRow, type MessageRow as StoredMessageRow } from "./message-row.js";
import {
  listStoredBlockRevisions,
  recordBlockRevisionMutation,
} from "./block-revision-control.js";
import type { BlockActorRef, BlockRevisionRecord } from "./block-store.js";
import {
  allocateBlockPosition,
  bumpChannelContentRevision,
  parseContentRevision,
  effectiveMessagePosition,
  finalizeMoveCommit,
  lockChannelMoves,
  resolveBlockPlacement,
  serializeMoveProvenance,
  type MessageMoveProvenanceRow,
  type MessageMoveRecord,
  type MovedChildTransition,
} from "./message-move.js";

import {
  runMessageEditRowUpdate,
  runMessageTombstoneRowUpdate,
  type PostgresDocumentPatchBatchInput,
  type PostgresDocumentPatchBatchResult,
} from "./message-document-patch.js";
export type {
  PostgresDocumentPatchBatchInput,
  PostgresDocumentPatchBatchResult,
  PostgresDocumentPatchOperation,
} from "./message-document-patch.js";

const messageCapabilityError = (failure: {
  code: "channel_not_found"; status: 404; message: string;
}) => new MessageAuthorityError(failure.code, failure.status, failure.message);

function messageChannelCapability(transaction: DatabaseTransaction,
  input: { spaceId: string; channelId: string; principal: MessagePrincipal },
  capability: ChannelCapability): Promise<ChannelCapabilityGrant> {
  return requireChannelCapability(transaction, { ...input, capability, error: messageCapabilityError });
}

export { MessageAuthorityError } from "./message-authority-error.js";

const MAX_HISTORY_PAGE = 200;
const MAX_SEARCH_CANDIDATE_PAGE = 1_000;
const MAX_OUTLINE_CANDIDATE_SCAN = 2_000;
const IDEMPOTENCY_TTL_MS = 30 * 24 * 60 * 60 * 1_000;

export type MessagePrincipal = { kind: "user" | "agent"; id: string };

export type PostgresMessageSenderIdentity =
  | { kind: "user"; id: string; email: string | null; displayName: string | null;
      avatarUrl: string | null; version: number }
  | { kind: "agent"; id: string; name: string; runtime: string; ownerUserId: string;
      ownerEmail: string | null; metadata: Record<string, unknown>; version: number };

export interface PostgresMessageAgentRunIdentity {
  registration: AgentRegistrationKey;
  runId: string;
  instanceId: string;
  channelId: string;
  channelInstanceId: number;
  /** Admitted repository, read from the proven Run rather than runtime tags. */
  repository?: string;
  /** Send-time presentation, read from the Instance row this append already
   *  locks for authorization. Absent when the Instance has reported none. */
  presentation?: Record<string, unknown>;
  /** Set only when the Run writes outside its own Channel: the Channel it came
   *  from and the message it was handling there, both read from the Run's own
   *  records. Never taken from the caller. */
  origin?: { channelId: string; runId: string; messageId?: string };
}

export interface PreparedPostgresMessageAppend {
  sequence: number;
  principal: MessagePrincipal;
  senderIdentity?: PostgresMessageSenderIdentity;
  agentRunIdentity?: PostgresMessageAgentRunIdentity;
  workTarget?: ResolvedMessageWorkTarget;
}

export interface PostgresMessageSequenceReservation {
  sequence: number;
  state: "reserved" | "committed";
}

export interface PreparedPostgresMessageRecord {
  codecId: string;
  payloadSchemaVersion: number;
  fieldPresenceBase64: string;
  payloadBundleBase64: string;
  bodyHash: string;
  senderSnapshotDigest: string;
  recordDigest: string;
  recordEncodedBytes: number;
  /** Derived from this payload by its writer; stored beside it, never instead of it. */
  preview: MessagePreview;
}

export interface PostgresMessagePlacement {
  spaceId: string;
  shardId: string;
  placementEpoch: number;
}

export interface AppendPostgresMessage {
  requestId: string;
  commandId: string;
  spaceId: string;
  channelId: string;
  messageId: string;
  sequence: number;
  principal: MessagePrincipal;
  senderKind: "user" | "agent" | "app" | "system";
  senderId: string;
  messageKind: string;
  sentAt: string;
  requestDigest: string;
  prepared: PreparedPostgresMessageRecord;
  /** The deployment does not charge this Space Agent credits (docs/design/agent-credits.md). */
  creditsWaived?: boolean;
  /** Computed from raw HTTP content by the trusted Agent send boundary. */
  agentSendFingerprint?: string;
  /** Explicit final intent, bound to the authenticated sender's Run below. */
  finalReplyExecutionId?: string;
  senderSnapshot: Record<string, unknown>;
  /** Legacy trusted resolver input. New PostgreSQL writes resolve attention atomically from attentionBody. */
  attentionTargets?: Array<{ subjectId: string; kind: "mention" | "broadcast" }>;
  attentionBody?: string;
  /** Hub-certified ordinary publication; imported history must never acquire an Ask action. */
  certifyMessageAsk?: boolean;
  /** The sender declares it is waiting on the people and Agents this message mentions. */
  awaitsResponse?: boolean;
  /** The sender asks that the Agents this message summons start; kept with the message for every later dispatch. */
  launch?: boolean;
  /** People a card waits on though it mentions nobody. Set by the Hub for its own cards, never by a caller. */
  waitsOnUserIds?: string[];
  /** Untrusted picker intent, validated against the canonical body and current grants. */
  invocationSelections?: unknown;
  runProof?: {
    runId: string;
    executionKey: string;
    instanceId: string;
  };
  attachments?: Record<string, unknown>[];
  attachmentOwnerUserId?: string;
  replyToMessageId?: string;
  /** Insert immediately after this block (inheriting its parent; after its children if top-level). */
  afterMessageId?: string;
  /** Attach under this block as a child (capped at one nesting level; independent of replyToMessageId). */
  underMessageId?: string;
  /** Reuse the authoritative Channel directory route already read by this HTTP request. */
  placement?: PostgresMessagePlacement;
}

interface AppendRunRow extends QueryResultRow {
  owner_user_id: string;
  channel_id: string;
  run_status: string;
  instance_status: string;
  instance_channel_id: string;
  channel_instance_id: string | number;
  presentation_json: Record<string, unknown> | null;
  metadata_json: Record<string, unknown> | null;
}

interface PreparedAppendContextRow extends QueryResultRow {
  sequence: string | number;
  sender_identity: Record<string, unknown> | null;
  channel_authorized: boolean;
}

interface AppendPreflightTail extends QueryResultRow {
  duplicate_exists: boolean;
  reservation_channel_id: string | null;
  reservation_sequence: string | number | null;
  reservation_state: "reserved" | "committed" | null;
  reservation_fact_digest: string | null;
}

interface AppendPreflightRow extends AppendPreflightTail {
  command_kind: string | null;
  request_digest: string | null;
  result_json: Record<string, unknown> | null;
  channel_id: string | null;
  channel_mode: string | null;
  channel_metadata_json: Record<string, unknown> | null;
  channel_authorized: boolean | null;
}

interface AppendAgentProbeRow extends QueryResultRow {
  command_kind: string | null;
  request_digest: string | null;
  result_json: Record<string, unknown> | null;
  run_channel_id: string | null;
}

interface AppendAgentAuthorizeRow extends AppendPreflightTail {
  run_json: AppendRunRow | null;
  binding_json: Record<string, unknown> | null;
  members_json: Array<{ user_id: string; role: string }> | null;
  access_json: Record<string, unknown> | null;
  actor_channel_authorized: boolean;
  target_agent_authorized: boolean;
  target_owner_authorized: boolean;
  source_agent_authorized: boolean;
  source_owner_authorized: boolean;
  origin_message_id: string | null;
}

interface AppendCommittedFactsRow extends QueryResultRow {
  search_rank: string;
  content_revision: string | number;
  channel_id: string;
}

interface MessageRow extends StoredMessageRow {
  /** Set on history reads only: who a payload-less tombstone was from. */
  tombstone_sender?: Record<string, unknown>;
}

interface ThreadSummaryRow extends QueryResultRow {
  root_message_id: string;
  thread_channel_id: string;
  thread_updated_at: Date | string;
  reply_count: string | number;
  reply_rows: MessageRow[];
}

interface MutableMessageRow extends MessageRow {
  space_id: string;
  channel_mode: string;
}

export interface PostgresMessageMutationBase {
  requestId: string;
  commandId: string;
  requestDigest: string;
  spaceId: string;
  channelId: string;
  messageId: string;
  expectedEntityVersion: number;
  principal: MessagePrincipal;
}

export type PostgresMessageCollectionMutation = PostgresMessageMutationBase & (
  | { kind: "reaction"; emoji: string; reactorLabel: string }
  | {
      kind: "annotation";
      action: "upsert" | "remove";
      annotationId: string;
      namespace?: string;
      payload?: Record<string, unknown>;
      authorLabel?: string;
    }
  | {
      kind: "document-comment";
      annotationId: string;
      payload: Record<string, unknown>;
      authorLabel: string;
    }
  | {
      kind: "attachment";
      action: "add" | "remove";
      attachmentId?: string;
      sealedAttachments?: Record<string, unknown>[];
      attachmentOwnerUserId?: string;
    }
);

export interface PostgresSenderSnapshotRepair {
  requestId: string;
  commandId: string;
  requestDigest: string;
  spaceId: string;
  channelId: string;
  principal: MessagePrincipal;
  agentId: string;
  repairedAt: string;
  repairs: Array<{
    messageId: string;
    expectedEntityVersion: number;
    expectedRecordDigest: string;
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
function billedAuthor(senderKind: string, senderId: string, snapshot: Record<string, unknown>,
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

const { text: bounded, positive, nonnegative, timestamp, hexDigest: digest } = commandFields((field) =>
  new MessageAuthorityError("invalid_command", 400, `${field} is invalid`));

/** What still waits on a reader in a conversation after a read: the mentions they
 * have not answered and anything past their cursor, as a catalog read reports it.
 * Read at answer time, never stored with the command's replayable result. */
async function remainingAttention(
  transaction: DatabaseTransaction, spaceId: string, channelId: string, subjectId: string, ackedSequence: number,
): Promise<Record<string, unknown> | undefined> {
  const waiting = (await transaction.query<QueryResultRow & {
    unread_count: string | number; message_id: string | null; kind: string | null;
    timeline_sequence: string | number | null; created_at: Date | string | null; kinds: string[] | null;
  }>({
    name: "message_ack_attention_summary_v2",
    text: `SELECT COUNT(*) AS unread_count,
        (ARRAY_AGG(message_id ORDER BY timeline_sequence DESC))[1] AS message_id,
        (ARRAY_AGG(kind ORDER BY timeline_sequence DESC))[1] AS kind,
        MAX(timeline_sequence) AS timeline_sequence,
        (ARRAY_AGG(created_at ORDER BY timeline_sequence DESC))[1] AS created_at,
        ARRAY_AGG(DISTINCT kind) AS kinds
      FROM data.message_attention item WHERE item.space_id=$1 AND item.subject_id=$2 AND item.channel_id=$3
        AND (${declaredWaitStandsSql("item")} OR item.timeline_sequence>$4)`,
    values: [spaceId, subjectId, channelId, ackedSequence], maxRows: 1,
  }))[0];
  if (!waiting || Number(waiting.unread_count) <= 0 || !waiting.message_id || !waiting.created_at) return undefined;
  const at = waiting.created_at instanceof Date ? waiting.created_at.toISOString() : String(waiting.created_at);
  return { channelId, unreadAttentionCount: Number(waiting.unread_count), lastAttentionAt: at,
    lastMessageId: waiting.message_id, lastMessageSequence: Number(waiting.timeline_sequence),
    primaryTriggerKind: waiting.kind,
    triggerKinds: ["broadcast", "mention", "reply"].filter(kind => waiting.kinds?.includes(kind)), updatedAt: at };
}

function iso(value: Date | string | null): string | null {
  return value === null ? null : checkedStoredIso(value,
    () => new MessageAuthorityError("postgres_fact_invalid", 500, "PostgreSQL timestamp is invalid"));
}

function channelRequest(input: {
  requestId: string;
  spaceId: string;
  channelId: string;
}): { requestId: string; spaceId: string; channelId: string } {
  return {
    requestId: bounded(input.requestId, "requestId", 200),
    spaceId: bounded(input.spaceId, "spaceId"),
    channelId: bounded(input.channelId, "channelId"),
  };
}

interface MessageMoveCommandBase {
  requestId: string;
  commandId: string;
  requestDigest: string;
  spaceId: string;
  channelId: string;
  messageId: string;
  principal: MessagePrincipal;
  actorSnapshot?: Record<string, unknown>;
  movedAt?: string;
}

function parsePlacementTargetIds(
  input: { afterMessageId?: string; underMessageId?: string },
  requireOne: boolean,
): { afterMessageId?: string; underMessageId?: string } {
  const afterMessageId = input.afterMessageId === undefined
    ? undefined : bounded(input.afterMessageId, "afterMessageId");
  const underMessageId = input.underMessageId === undefined
    ? undefined : bounded(input.underMessageId, "underMessageId");
  if (afterMessageId !== undefined && underMessageId !== undefined) {
    throw new MessageAuthorityError("invalid_command", 400, "afterMessageId and underMessageId cannot both be set");
  }
  if (requireOne && afterMessageId === undefined && underMessageId === undefined) {
    throw new MessageAuthorityError(
      "invalid_command", 400, "Exactly one of afterMessageId or underMessageId is required",
    );
  }
  return { afterMessageId, underMessageId };
}

function messageScope(input: {
  requestId: string;
  spaceId: string;
  channelId: string;
  principal: MessagePrincipal;
}): { requestId: string; spaceId: string; channelId: string; principal: MessagePrincipal } {
  if (input.principal.kind !== "user" && input.principal.kind !== "agent") {
    throw new MessageAuthorityError("invalid_principal", 400, "principal is invalid");
  }
  return {
    ...channelRequest(input),
    principal: { kind: input.principal.kind, id: bounded(input.principal.id, "principal.id") },
  };
}

function messageIdentity(input: Parameters<typeof messageScope>[0] & { messageId: string }) {
  return { ...messageScope(input), messageId: bounded(input.messageId, "messageId") };
}

function requireMessageUpdate(rows: readonly QueryResultRow[]): void {
  if (!rows[0]) throw new MessageAuthorityError("message_version_conflict", 409, "Message version changed");
}

async function activeAppendPrincipal(transaction: DatabaseTransaction,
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
async function putMessageAnnotation(transaction: DatabaseTransaction, name: string, input: {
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
async function writeMessageCollection(transaction: DatabaseTransaction, name: string, input: {
  spaceId: string; channelId: string; messageId: string;
  column: "reactions_json" | "annotations_json" | "attachments_json"; invocationInputVersion: string | null;
  collection: Record<string, unknown>[]; entityVersion: number; expectedVersion: number; now: string;
}): Promise<void> {
  const invocation = input.invocationInputVersion === null ? ""
    : ` invocation_input_version = ${input.invocationInputVersion},`;
  const updated = await transaction.query({
    name,
    text: `UPDATE data.messages SET ${input.column} = $4::jsonb, entity_version = $5,${invocation}
      updated_at = $6 WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
      AND entity_version = $7 RETURNING message_id`,
    values: [input.spaceId, input.channelId, input.messageId, JSON.stringify(input.collection),
      input.entityVersion, input.now, input.expectedVersion], maxRows: 1,
  });
  requireMessageUpdate(updated);
}

/** A command that changes one message at the entity version its caller saw. */
function messageMutation(input: PostgresMessageMutationBase) {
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

function parseAgentRunProof(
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

async function effectiveAppendPrincipal(
  transaction: DatabaseTransaction,
  input: {
    spaceId: string;
    channelId: string;
    principal: MessagePrincipal;
    runProof?: AppendPostgresMessage["runProof"];
  },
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
  let run = (await readRun())[0];
  if (hold && run) {
    await lockAgentRunChannels(transaction, run.channel_id, input.channelId);
    const locked = (await readRun(true))[0];
    if (locked?.channel_id !== run.channel_id) throw new MessageAuthorityError(
      "agent_run_forbidden", 403, "Agent Run Channel changed", false, "channel_changed",
    );
    run = locked;
  }
  const metadata = run?.metadata_json ?? {};
  // A transport disconnect changes presence, not this exact Run's authority.
  // Terminal Runs, replacement bindings and explicit lifecycle fences still deny.
  // A Run acts as its Instance.
  const forbiddenReason = agentRunForbiddenReason({
    run: run ? { runStatus: run.run_status, channelId: run.channel_id,
      instanceChannelId: run.instance_channel_id, metadata } : undefined,
    agentId: input.principal.id, proof,
  });
  if (!run || forbiddenReason) {
    throw new MessageAuthorityError(
      "agent_run_forbidden", 403, "Message requires its exact active Agent Run", false, forbiddenReason ?? "run_missing",
    );
  }
  const channelInstanceId = Number(run.channel_instance_id);
  const admission = await requireRunRegistrationAccess(transaction, { runId: proof.runId, channelId: run.channel_id,
    phase: run.run_status === "starting" ? "admission" : "continuation", lock: hold ? "hold" : "none",
    error: (code, status) => new MessageAuthorityError(code, status, "Registration no longer authorizes this Run") });
  if (!Number.isSafeInteger(channelInstanceId) || channelInstanceId < 1) {
    throw new MessageAuthorityError(
      "agent_run_identity_invalid", 503, "Agent Run Instance identity is unavailable", true,
    );
  }
  const presentation = run.presentation_json;
  const repository = typeof metadata.remoteRepo === "string" ? repoSummonReference(metadata.remoteRepo) : undefined;
  const agentRunIdentity: PostgresMessageAgentRunIdentity = {
    registration: { ownerUserId: admission.key.ownerUserId, machineId: admission.key.machineId,
      harness: admission.key.harness },
    runId: proof.runId,
    instanceId: proof.instanceId,
    channelId: run.instance_channel_id,
    channelInstanceId,
    ...(repository ? { repository } : {}),
    ...(presentation && typeof presentation === "object" && !Array.isArray(presentation) &&
        Object.keys(presentation).length > 0
      ? { presentation }
      : {}),
  };
  if (run.channel_id !== input.channelId) {
    await requireAgentChannelAccess(transaction, {
      spaceId: input.spaceId, channelId: input.channelId, agentId: input.principal.id,
      runProof: proof, capability,
    });
    agentRunIdentity.origin = await agentRunOrigin(transaction, proof.runId, run.channel_id);
  }
  return { principal: input.principal, agentRunIdentity,
    runOwnerUserId: bounded(run.owner_user_id, "run.ownerUserId") };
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

function preparedDigests(prepared: PreparedPostgresMessageRecord) {
  return {
    bodyHash: digest(prepared.bodyHash, "prepared.bodyHash"),
    recordDigest: digest(prepared.recordDigest, "prepared.recordDigest"),
    senderSnapshotDigest: digest(prepared.senderSnapshotDigest, "prepared.senderSnapshotDigest"),
  };
}

function recordMessageBlockRevision(
  transaction: DatabaseTransaction,
  mutation: { spaceId: string; channelId: string; messageId: string; expectedVersion: number; principal: MessagePrincipal },
  candidate: MutableMessageRow,
  input: {
    entityVersion: number;
    kind: "edit" | "recall" | "delete" | "restore";
    previousBody: string | null;
    nextBody: string | null;
    nextPayloadBundleBase64: string | null;
    nextContentHash: string;
    sourceExecutionId?: string | null;
    basedOnRevision?: number | null;
    coalesceWindowMs?: number;
    now: string;
  },
) {
  const previousAuthorKind: BlockActorRef["kind"] =
    candidate.author_kind === "agent" || candidate.author_kind === "app" ||
    candidate.author_kind === "system" ? candidate.author_kind : "user";
  return recordBlockRevisionMutation(transaction, {
    spaceId: mutation.spaceId,
    blockId: mutation.messageId,
    sourceContainerId: mutation.channelId,
    previousVersion: mutation.expectedVersion,
    nextVersion: input.entityVersion,
    kind: input.kind,
    previousAuthor: { kind: previousAuthorKind, id: candidate.author_id },
    previousCreatedAt: iso(candidate.sent_at) ?? input.now,
    previousSnapshot: {
      body: input.previousBody,
      payloadBundleBase64: candidate.payload_bundle_base64,
      contentHash: candidate.content_hash,
    },
    nextSnapshot: {
      body: input.nextBody,
      payloadBundleBase64: input.nextPayloadBundleBase64,
      contentHash: input.nextContentHash,
    },
    actor: { kind: mutation.principal.kind, id: mutation.principal.id },
    sourceExecutionId: input.sourceExecutionId ?? null,
    basedOnRevision: input.basedOnRevision ?? null,
    blockKind: candidate.block_kind ?? null,
    occurredAt: input.now,
    ...(input.coalesceWindowMs !== undefined ? { coalesceWindowMs: input.coalesceWindowMs } : {}),
  });
}

function assertRecallUndoAuthor(
  row: MutableMessageRow,
  principal: MessagePrincipal,
): void {
  if (row.recalled_at !== null &&
      (row.author_kind !== principal.kind || row.author_id !== principal.id)) {
    throw new MessageAuthorityError(
      "forbidden",
      403,
      "Only the original author can undo a recalled block",
    );
  }
}

async function mutableMessage(
  transaction: DatabaseTransaction,
  input: { spaceId: string; channelId: string; messageId: string; principal: MessagePrincipal },
  lock: boolean,
  access: MessageMutationAccess,
  includeDeleted = false,
): Promise<MutableMessageRow> {
  const channel = await messageChannelCapability(transaction, input,
    lock ? "message_active_command" : "message_active_command_preflight");
  const rows = await transaction.query<MutableMessageRow>({
    name: lock ? "message_mutation_candidate_lock_v1" : includeDeleted
      ? "message_mutation_candidate_read_deleted_v1" : "message_mutation_candidate_read_v1",
    text: `SELECT m.* FROM data.messages m WHERE m.space_id = $1 AND m.channel_id = $2
      AND m.message_id = $3 ${includeDeleted && !lock ? "" : "AND m.deleted_at IS NULL"} LIMIT 1${lock ? " FOR UPDATE" : ""}`,
    values: [input.spaceId, input.channelId, input.messageId], maxRows: 1,
  });
  const stored = rows[0];
  if (!stored) throw new MessageAuthorityError("message_not_found", 404, "Message not found");
  const message = { ...stored, channel_mode: channel.mode };
  if (access === "participant") return message;
  if (message.author_kind === input.principal.kind && message.author_id === input.principal.id) {
    return message;
  }
  const isCollaborativeProse =
    (message.author_kind === "user" || message.author_kind === "agent") &&
    message.message_kind === "xmatrix.message.text";
  if (access === "coedit") {
    if (input.principal.kind === "user" || input.principal.kind === "agent") {
      if (isCollaborativeProse) return message;
      throw new MessageAuthorityError(
        "message_not_editable", 409, "System and app blocks cannot be edited collaboratively",
      );
    }
    throw new MessageAuthorityError("forbidden", 403, "Principal cannot mutate this message");
  }
  if (access === "coedit_or_admin" &&
      (input.principal.kind === "user" || input.principal.kind === "agent") &&
      isCollaborativeProse) {
    return message;
  }
  if (input.principal.kind === "user") {
    const admins = await transaction.query({
      name: "message_mutation_admin_v1",
      text: `SELECT user_id FROM data.space_members WHERE space_id = $1 AND user_id = $2
        AND role IN ('owner','admin') LIMIT 1`,
      values: [input.spaceId, input.principal.id], maxRows: 1,
    });
    if (admins[0]) return message;
  }
  if (access === "coedit_or_admin") {
    throw new MessageAuthorityError(
      "message_not_editable", 409, "System and app blocks cannot be removed collaboratively",
    );
  }
  throw new MessageAuthorityError("forbidden", 403, "Principal cannot mutate this message");
}

async function mutationReplay(
  transaction: DatabaseTransaction,
  input: { spaceId: string; commandId: string; commandKind: string; requestDigest: string },
  name = "message_mutation_idempotency_read_v1",
): Promise<Record<string, unknown> | null> {
  return readSpaceCommandReplay(
    transaction,
    name,
    input,
    () => new MessageAuthorityError("idempotency_conflict", 409, "Command id was reused"),
    { ignoreExpiry: true },
  );
}

// Old append writers used the Channel timeline position as the message event
// sequence. Mutations use entity versions, so a second message's first edit or
// recall collided with its create event. Correct only the exact legacy create
// event while the caller holds the authorized canonical message row lock. Keep
// its payload, identity and delivery/lease state intact; unexpected rows still
// fail the unique constraint instead of dropping an event.
export async function normalizeMessageCreateEvent(
  transaction: DatabaseTransaction,
  input: { spaceId: string; channelId: string; messageId: string },
): Promise<void> {
  await transaction.query({
    name: "message_create_event_sequence_normalize_v1",
    text: `UPDATE data.outbox o SET aggregate_sequence = 1 FROM data.messages m
      WHERE o.outbox_id = $1 AND o.space_id = $2 AND o.topic = 'message'
        AND o.aggregate_kind = 'message' AND o.aggregate_id = $3
        AND m.space_id = $2 AND m.channel_id = $4 AND m.message_id = $3
        AND o.aggregate_sequence = m.timeline_sequence AND o.aggregate_sequence <> 1
        AND o.payload_json @> '{"entityVersion":1}'::jsonb
        AND o.payload_json->>'messageId' = $3 AND o.payload_json->>'channelId' = $4
        AND o.payload_json->>'sequence' = m.timeline_sequence::text`,
    values: [`message:${input.spaceId}:${input.messageId}:1`,
      input.spaceId, input.messageId, input.channelId], maxRows: 0,
  });
}

async function applyMessageEditRowUpdate(
  transaction: DatabaseTransaction,
  input: Omit<Parameters<typeof runMessageEditRowUpdate>[1], "previewJson">,
): Promise<void> {
  const ok = await runMessageEditRowUpdate(transaction, {
    ...input,
    previewJson: storedMessagePreview(input.prepared.preview),
  });
  if (!ok) requireMessageUpdate([]);
}

const MAX_DOCUMENT_RECOVERY_OP_IDS = 64;
const MAX_DOCUMENT_RECOVERY_OP_ID_LENGTH = 200;

export function normalizeDocumentRecoveryOpIds(raw: unknown): readonly string[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > MAX_DOCUMENT_RECOVERY_OP_IDS) {
    throw new MessageAuthorityError("invalid_command", 400, "recoveryOpIds must be an array of at most 64 IDs");
  }
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") {
      throw new MessageAuthorityError("invalid_command", 400, "recoveryOpIds entries must be non-empty strings");
    }
    const trimmed = entry.trim();
    if (!trimmed || trimmed.length > MAX_DOCUMENT_RECOVERY_OP_ID_LENGTH) {
      throw new MessageAuthorityError("invalid_command", 400, "recoveryOpIds entries must be 1..200 characters");
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      normalized.push(trimmed);
    }
  }
  return normalized;
}

async function querySettledDocumentRecoveryOps(
  transaction: DatabaseTransaction,
  input: { readonly spaceId: string; readonly docId: string; readonly opIds: readonly string[] },
): Promise<string[]> {
  if (input.opIds.length === 0) return [];
  const rows = await transaction.query<{ op_id: string }>({
    name: "document_settled_ops_query_v1",
    text: `SELECT op_id
      FROM data.document_settled_ops
      WHERE space_id = $1 AND doc_id = $2 AND op_id = ANY($3::text[])
      ORDER BY op_id ASC`,
    values: [input.spaceId, input.docId, [...input.opIds]],
    maxRows: MAX_DOCUMENT_RECOVERY_OP_IDS,
  });
  return rows.map((row) => String(row.op_id));
}

async function recordSettledDocumentRecoveryOps(
  transaction: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly docId: string;
    readonly opIds: readonly string[];
    readonly appliedVersion: number;
  },
): Promise<string[]> {
  if (input.opIds.length === 0) return [];
  await transaction.query({
    name: "document_settled_ops_insert_v1",
    text: `INSERT INTO data.document_settled_ops (space_id, doc_id, op_id, outcome, applied_version)
      SELECT $1, $2, op_id, 'applied', $3
      FROM unnest($4::text[]) AS t(op_id)
      ON CONFLICT (space_id, doc_id, op_id) DO NOTHING`,
    values: [input.spaceId, input.docId, input.appliedVersion, [...input.opIds]],
    maxRows: 0,
  });
  return querySettledDocumentRecoveryOps(transaction, {
    spaceId: input.spaceId,
    docId: input.docId,
    opIds: input.opIds,
  });
}

async function readReadableChannelBlockRow(
  transaction: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly blockId: string;
    readonly principal: MessagePrincipal;
  },
): Promise<{ readonly row: MutableMessageRow; readonly homeContainerId: string }> {
  await messageChannelCapability(
    transaction,
    { spaceId: input.spaceId, channelId: input.channelId, principal: input.principal },
    "message_content_read",
  );
  const rows = await transaction.query<MutableMessageRow>({
    name: "block_revision_message_read_v1",
    text: `SELECT m.* FROM data.messages m
      WHERE m.space_id = $1 AND m.channel_id = $2 AND m.message_id = $3
        AND m.deleted_at IS NULL
      LIMIT 1`,
    values: [input.spaceId, input.channelId, input.blockId],
    maxRows: 1,
  });
  const row = rows[0];
  if (!row) throw new MessageAuthorityError("message_not_found", 404, "Block not found");
  const homeContainerId = typeof row.home_container_id === "string" && row.home_container_id.length > 0
    ? row.home_container_id
    : row.channel_id;
  if (homeContainerId !== input.channelId) {
    await messageChannelCapability(
      transaction,
      { spaceId: input.spaceId, channelId: homeContainerId, principal: input.principal },
      "message_content_read",
    );
  }
  return { row, homeContainerId };
}

async function applyMessageTombstoneRowUpdate(
  transaction: DatabaseTransaction,
  input: Parameters<typeof runMessageTombstoneRowUpdate>[1],
): Promise<void> {
  if (!(await runMessageTombstoneRowUpdate(transaction, input))) requireMessageUpdate([]);
}

function optionalMutationLiveRouting(
  transaction: DatabaseTransaction,
  spaceId: string,
  channelId: string,
  principal: MessagePrincipal,
  includeLiveRouting: boolean | undefined,
): Promise<MessageLiveRouting | undefined> {
  if (includeLiveRouting !== true) return Promise.resolve(undefined);
  return messageLiveRouting(
    transaction, spaceId, channelId, [],
    principal.kind === "user" ? principal.id : undefined,
    { optionalOnEmptyRow: true },
  );
}

async function recordMessageMutationAndOutbox(
  transaction: DatabaseTransaction,
  input: {
    spaceId: string;
    channelId: string;
    messageId: string;
    entityVersion: number;
    mutationKind: "edit" | "recall" | "delete" | "reaction" | "annotation" | "attachment";
    mutation: Record<string, unknown>;
    principal: MessagePrincipal | { kind: "system"; id: string };
    result: Record<string, unknown>;
    now: string;
  },
): Promise<void> {
  await normalizeMessageCreateEvent(transaction, input);
  await transaction.query({
    name: "message_mutation_ledger_v1",
    text: `INSERT INTO data.message_mutations
      (space_id, channel_id, message_id, entity_version, mutation_kind, mutation_json,
       actor_kind, actor_id, occurred_at) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9)`,
    values: [input.spaceId, input.channelId, input.messageId, input.entityVersion,
      input.mutationKind, JSON.stringify(input.mutation), input.principal.kind,
      input.principal.id, input.now], maxRows: 0,
  });
  await writeOutbox(transaction, {
    name: "message_mutation_outbox_v1",
    outboxId: `message:${input.spaceId}:${input.messageId}:${input.entityVersion}`,
    spaceId: input.spaceId,
    topic: "message",
    aggregateKind: "message",
    aggregateId: input.messageId,
    aggregateSequence: input.entityVersion,
    payload: input.result,
    at: input.now,
  });
}

async function finalizeMutation(
  transaction: DatabaseTransaction,
  input: {
    spaceId: string;
    channelId: string;
    messageId: string;
    commandId: string;
    commandKind: string;
    requestDigest: string;
    entityVersion: number;
    mutationKind: "edit" | "recall" | "delete" | "reaction" | "annotation" | "attachment";
    mutation: Record<string, unknown>;
    /** `system` only for the Hub's own judgments (annotateAsSystem). */
    principal: MessagePrincipal | { kind: "system"; id: string };
    result: Record<string, unknown>;
    now: string;
    /** Defaults to true. Set false only for ephemeral in-progress work-activity checkpoints so they do not thrash channel history caches before the span finalizes. */
    bumpContentRevision?: boolean;
  },
): Promise<number | undefined> {
  // Normalize any retained pre-fix create outbox row before inserting the new
  // entityVersion outbox row so unique (space_id, aggregate_id, aggregate_sequence)
  // sees the updated row first.
  await normalizeMessageCreateEvent(transaction, input);
  const outboxId = `message:${input.spaceId}:${input.messageId}:${input.entityVersion}`;
  const mutationJson = JSON.stringify(input.mutation);
  const resultJson = JSON.stringify(input.result);
  const expiresAt = new Date(Date.parse(input.now) + IDEMPOTENCY_TTL_MS).toISOString();
  const values = [
    input.spaceId, input.channelId, input.messageId, input.entityVersion,
    input.mutationKind, mutationJson, input.principal.kind, input.principal.id,
    input.now, outboxId, resultJson, input.commandId, input.commandKind,
    input.requestDigest, expiresAt,
  ];
  if (input.bumpContentRevision === false) {
    await transaction.query({
      name: "message_mutation_finalize_no_bump_v1",
      text: `WITH ledger AS (
          INSERT INTO data.message_mutations
            (space_id, channel_id, message_id, entity_version, mutation_kind, mutation_json,
             actor_kind, actor_id, occurred_at) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9)
        ), outbox AS (
          INSERT INTO data.outbox
            (outbox_id,space_id,topic,aggregate_kind,aggregate_id,aggregate_sequence,
             payload_json,status,attempts,available_at,lease_until,created_at,updated_at)
          VALUES ($10,$1,'message','message',$3,$4,$11::jsonb,'pending',0,$9,NULL,$9,$9)
        )
        INSERT INTO data.idempotency_keys
          (space_id,idempotency_key,command_kind,request_digest,result_json,commit_sequence,created_at,expires_at)
        VALUES ($1,$12,$13,$14,$11::jsonb,NULL,$9,$15)`,
      values,
      maxRows: 0,
    });
    return undefined;
  }
  const rows = await transaction.query<{ content_revision: string | number }>({
    name: "message_mutation_finalize_v1",
    text: `WITH ledger AS (
        INSERT INTO data.message_mutations
          (space_id, channel_id, message_id, entity_version, mutation_kind, mutation_json,
           actor_kind, actor_id, occurred_at) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9)
      ), outbox AS (
        INSERT INTO data.outbox
          (outbox_id,space_id,topic,aggregate_kind,aggregate_id,aggregate_sequence,
           payload_json,status,attempts,available_at,lease_until,created_at,updated_at)
        VALUES ($10,$1,'message','message',$3,$4,$11::jsonb,'pending',0,$9,NULL,$9,$9)
      ), rev AS (
        INSERT INTO data.channel_content_counters
          (space_id, channel_id, content_revision, updated_at) VALUES ($1,$2,1,$9)
        ON CONFLICT (space_id, channel_id) DO UPDATE SET
          content_revision = data.channel_content_counters.content_revision + EXCLUDED.content_revision,
          updated_at = EXCLUDED.updated_at
        RETURNING content_revision
      ), replay AS (
        INSERT INTO data.idempotency_keys
          (space_id,idempotency_key,command_kind,request_digest,result_json,commit_sequence,created_at,expires_at)
        SELECT $1,$12,$13,$14,
          $11::jsonb || jsonb_build_object('contentRevision', rev.content_revision),
          NULL,$9,$15
        FROM rev
      )
      SELECT content_revision FROM rev`,
    values,
    maxRows: 1,
  });
  return parseContentRevision(rows[0]?.content_revision);
}

/** The empty-body hash every delete tombstone records. */
const REDACTED_CONTENT_HASH = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

/**
 * A provider's terms bound how long what it returned may be stored. Messages
 * the app authored (connector receipts, inbound events) created at or before
 * `cutoff` become delete tombstones, as an author's delete leaves them: body,
 * preview and archive pointer go; the ledger records the system as actor.
 */
export async function expireAppAuthoredMessages(transaction: DatabaseTransaction, input: {
  spaceId: string; appId: string; cutoff: string; now: string; limit: number;
}): Promise<number> {
  const rows = await transaction.query<QueryResultRow>({
    name: "message_app_retention_delete_batch_v1",
    text: `WITH due AS MATERIALIZED (
        SELECT m.channel_id,m.message_id,m.entity_version,m.entity_version+1 AS next_version,
          m.timeline_sequence,c.mode AS channel_mode
        FROM data.messages m JOIN data.channels c ON c.space_id=m.space_id AND c.channel_id=m.channel_id
        WHERE m.space_id=$1 AND m.author_kind='app' AND m.author_id=$2 AND m.deleted_at IS NULL
          AND m.created_at <= $3::timestamptz
        ORDER BY m.created_at,m.message_id LIMIT $4 FOR UPDATE OF m SKIP LOCKED
      ), deleted AS MATERIALIZED (
        UPDATE data.messages m SET deleted_at = $5, entity_version = due.next_version,
          invocation_input_version = due.next_version, updated_at = $5,
          content_hash = $6, payload_kind = 'redacted', payload_ref = $7,
          archive_source_json = NULL, field_presence_base64 = NULL,
          payload_bundle_base64 = NULL, legacy_body = NULL, body_hash = NULL,
          sender_snapshot_digest = NULL, record_digest = NULL, record_encoded_bytes = NULL,
          preview_json = NULL
        FROM due
        WHERE m.space_id = $1 AND m.channel_id = due.channel_id
          AND m.message_id = due.message_id AND m.entity_version = due.entity_version
        RETURNING due.channel_id,due.message_id,due.next_version AS entity_version,
          due.timeline_sequence,due.channel_mode
      ), normalized_outbox AS (
        UPDATE data.outbox o SET aggregate_sequence = 1
        FROM deleted d
        WHERE o.outbox_id = 'message:' || $1 || ':' || d.message_id || ':1'
          AND o.space_id = $1 AND o.topic = 'message'
          AND o.aggregate_kind = 'message' AND o.aggregate_id = d.message_id
          AND o.aggregate_sequence = d.timeline_sequence AND o.aggregate_sequence <> 1
          AND o.payload_json @> '{"entityVersion":1}'::jsonb
          AND o.payload_json->>'messageId' = d.message_id
          AND o.payload_json->>'channelId' = d.channel_id
          AND o.payload_json->>'sequence' = d.timeline_sequence::text
      )
      SELECT channel_id,message_id,entity_version,timeline_sequence,channel_mode FROM deleted`,
    values: [input.spaceId, input.appId, input.cutoff, input.limit, input.now,
      REDACTED_CONTENT_HASH, `redacted:${REDACTED_CONTENT_HASH}`],
    maxRows: input.limit,
  });
  if (!rows.length) return 0;
  const items = rows.map((row) => {
    const channelId = String(row.channel_id), messageId = String(row.message_id);
    const entityVersion = Number(row.entity_version);
    return {
      channel_id: channelId,
      message_id: messageId,
      entity_version: entityVersion,
      command_id: `retention:${messageId}`.slice(0, 200),
      result_json: {
        messageId, channelId, spaceId: input.spaceId,
        visibilityScopeId: channelVisibilityScope({ mode: String(row.channel_mode), channelId, spaceId: input.spaceId }),
        sequence: Number(row.timeline_sequence), entityVersion, committedAt: input.now, deletedAt: input.now,
      },
    };
  });
  await transaction.query({
    name: "message_app_retention_finalize_batch_v1",
    text: `WITH items AS MATERIALIZED (
        SELECT * FROM jsonb_to_recordset($2::jsonb) AS item(
          channel_id text,message_id text,entity_version bigint,
          command_id text,result_json jsonb
        )
      ), ledger AS (
        INSERT INTO data.message_mutations
          (space_id,channel_id,message_id,entity_version,mutation_kind,mutation_json,
           actor_kind,actor_id,occurred_at)
        SELECT $1,item.channel_id,item.message_id,item.entity_version,'delete',$3::jsonb,
          'system','xmatrix',$4
        FROM items item
      ), channel_deltas AS (
        SELECT channel_id,COUNT(*)::bigint AS delta FROM items GROUP BY channel_id
      ), counters AS (
        INSERT INTO data.channel_content_counters
          (space_id,channel_id,content_revision,updated_at)
        SELECT $1,cd.channel_id,cd.delta,$4 FROM channel_deltas cd
        ON CONFLICT (space_id,channel_id) DO UPDATE SET
          content_revision = data.channel_content_counters.content_revision + EXCLUDED.content_revision,
          updated_at = EXCLUDED.updated_at
      ), outbox_rows AS (
        INSERT INTO data.outbox
          (outbox_id,space_id,topic,aggregate_kind,aggregate_id,aggregate_sequence,
           payload_json,status,attempts,available_at,lease_until,created_at,updated_at)
        SELECT 'message:'||$1||':'||item.message_id||':'||item.entity_version,
          $1,'message','message',item.message_id,item.entity_version,
          item.result_json,'pending',0,$4,NULL,$4,$4
        FROM items item
      )
      INSERT INTO data.idempotency_keys
        (space_id,idempotency_key,command_kind,request_digest,result_json,
         commit_sequence,created_at,expires_at)
      SELECT $1,item.command_id,'message-delete',$5,item.result_json,NULL,$4,$6
      FROM items item`,
    values: [input.spaceId, JSON.stringify(items), JSON.stringify({ redacted: true, retention: input.appId }),
      input.now, REDACTED_CONTENT_HASH, new Date(Date.parse(input.now) + IDEMPOTENCY_TTL_MS).toISOString()],
    maxRows: 0,
  });
  return rows.length;
}

async function liveRecipientUserIds(
  transaction: DatabaseTransaction,
  spaceId: string,
  channelId: string,
): Promise<string[]> {
  const recipients = await transaction.query<QueryResultRow & {
    user_id: string;
    recipient_count: string | number;
  }>({
    name: "message_live_routing_recipients_v4",
    text: `SELECT recipient.user_id, COUNT(*) OVER () AS recipient_count FROM (
        SELECT DISTINCT m.user_id FROM data.space_members m JOIN data.channels c
          ON c.space_id = m.space_id
        WHERE c.space_id = $1 AND c.channel_id = $2
          AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c",
            principalKindSql: "'user'", principalIdSql: "m.user_id" })}
      ) recipient ORDER BY recipient.user_id LIMIT 10000`,
    values: [spaceId, channelId], maxRows: 10_000,
  });
  if (Number(recipients[0]?.recipient_count ?? 0) > 10_000) throw new MessageAuthorityError(
    "live_recipient_limit_exceeded", 503, "Live recipients exceed 10000",
  );
  return recipients.map((row) => row.user_id);
}

/**
 * The owners of the Channel's active Runs. An Agent Instance's socket lives in
 * its owner's Runtime cell, so these are the cells a delivery for the
 * Channel's Agents reaches. The Run's status, not the Instance's reported
 * presence, decides: a cell holding no live socket for the Channel delivers
 * nothing, but an Instance whose presence has not caught up must not be
 * skipped.
 */
async function liveInstanceOwnerUserIds(
  transaction: DatabaseTransaction,
  channelId: string,
): Promise<string[]> {
  const owners = await transaction.query<QueryResultRow & { owner_user_id: string }>({
    name: "message_live_routing_instance_owners_v1",
    text: `SELECT DISTINCT r.owner_user_id FROM data.runs r
      WHERE r.channel_id = $1 AND r.status IN (${ACTIVE_RUN_STATUS_SQL})
      ORDER BY r.owner_user_id LIMIT 513`,
    values: [channelId], maxRows: 513,
  });
  if (owners.length > 512) throw new MessageAuthorityError(
    "live_recipient_limit_exceeded", 503, "Active Run owners exceed 512",
  );
  return owners.map((row) => row.owner_user_id);
}

/**
 * Who a committed message reaches live, and which of them it notifies with
 * their unread attention summary. `attention` is the message's attention rows;
 * the append computes this in its own transaction so the message can be
 * delivered the moment it commits, with no read after it.
 */
async function messageLiveRouting(
  transaction: DatabaseTransaction,
  spaceId: string,
  channelId: string,
  attention: readonly { subject_id: string; kind: string }[],
  holderUserId?: string,
): Promise<MessageLiveRouting>;
async function messageLiveRouting(
  transaction: DatabaseTransaction,
  spaceId: string,
  channelId: string,
  attention: readonly { subject_id: string; kind: string }[],
  holderUserId: string | undefined,
  options: { optionalOnEmptyRow: true },
): Promise<MessageLiveRouting | undefined>;
async function messageLiveRouting(
  transaction: DatabaseTransaction,
  spaceId: string,
  channelId: string,
  attention: readonly { subject_id: string; kind: string }[],
  holderUserId?: string,
  options?: { optionalOnEmptyRow?: boolean },
): Promise<MessageLiveRouting | undefined> {
  // Read live recipients, active Run owners, notified attention summaries, and
  // any open question cards waiting on the sending/editing Human in one
  // statement so every append/edit delivers immediately with zero extra DB RTTs.
  const row = (await transaction.query<QueryResultRow & {
    recipient_count: string | number;
    recipient_user_ids: string[] | null;
    instance_owner_user_ids: string[] | null;
    attention_summaries: Array<{
      subject_id: string; unread_count: string | number; message_id: string; kind: string;
      timeline_sequence: string | number; created_at: Date | string; kinds: string[];
    }> | null;
    open_questions?: Array<{
      request_ref: string; asker_instance_id: string; text: string | null;
    }> | null;
  }>({
    name: "message_live_routing_v1",
    text: `WITH recipients AS MATERIALIZED (
        SELECT recipient.user_id, COUNT(*) OVER () AS recipient_count FROM (
          SELECT DISTINCT m.user_id FROM data.space_members m JOIN data.channels c
            ON c.space_id = m.space_id
          WHERE c.space_id = $1 AND c.channel_id = $2
            AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c",
              principalKindSql: "'user'", principalIdSql: "m.user_id" })}
        ) recipient ORDER BY recipient.user_id LIMIT 10000
      ), owners AS (
        SELECT DISTINCT r.owner_user_id FROM data.runs r
        WHERE r.channel_id = $2 AND r.status IN (${ACTIVE_RUN_STATUS_SQL})
        ORDER BY r.owner_user_id LIMIT 513
      ), summaries AS (
        SELECT subject.subject_id,COUNT(*) AS unread_count,
          (ARRAY_AGG(a.message_id ORDER BY a.timeline_sequence DESC))[1] AS message_id,
          (ARRAY_AGG(a.kind ORDER BY a.timeline_sequence DESC))[1] AS kind,
          MAX(a.timeline_sequence) AS timeline_sequence,
          (ARRAY_AGG(a.created_at ORDER BY a.timeline_sequence DESC))[1] AS created_at,
          ARRAY_AGG(DISTINCT a.kind) AS kinds
        FROM unnest($3::text[]) subject(subject_id)
        JOIN recipients rec ON rec.user_id = substr(subject.subject_id, 6)
        JOIN data.message_attention a ON a.space_id=$1 AND a.channel_id=$2 AND a.subject_id=subject.subject_id
        WHERE (${declaredWaitStandsSql("a")} OR a.timeline_sequence>COALESCE((SELECT acknowledged_sequence FROM data.delivery_cursors cursor_row
          WHERE cursor_row.space_id=$1 AND cursor_row.channel_id=$2 AND cursor_row.subject_id=subject.subject_id), 0))
        GROUP BY subject.subject_id
      ), open_questions AS (
        SELECT r.request_ref, p.author_id AS asker_instance_id,
          p.ledger_json->'requests'->r.request_id->>'text' AS text
        FROM data.norn_requests r
        JOIN data.norn_programs p ON p.space_id = r.space_id AND p.program_id = r.program_id
        WHERE $4::text IS NOT NULL AND EXISTS (SELECT 1 FROM owners)
          AND r.space_id = $1 AND r.channel_id = $2 AND r.holder_user_id = $4
          AND r.settled_at IS NULL AND p.author_kind = 'agent'
          AND p.program_id LIKE 'norn-ask:%'
        ORDER BY r.created_at DESC LIMIT 20
      )
      SELECT
        COALESCE((SELECT MAX(recipient_count) FROM recipients), 0) AS recipient_count,
        COALESCE((SELECT jsonb_agg(user_id ORDER BY user_id) FROM recipients), '[]'::jsonb) AS recipient_user_ids,
        COALESCE((SELECT jsonb_agg(owner_user_id ORDER BY owner_user_id) FROM owners), '[]'::jsonb) AS instance_owner_user_ids,
        COALESCE((SELECT jsonb_agg(jsonb_build_object(
          'subject_id', s.subject_id, 'unread_count', s.unread_count, 'message_id', s.message_id,
          'kind', s.kind, 'timeline_sequence', s.timeline_sequence,
          'created_at', s.created_at, 'kinds', s.kinds
        )) FROM summaries s), '[]'::jsonb) AS attention_summaries,
        COALESCE((SELECT jsonb_agg(jsonb_build_object(
          'request_ref', q.request_ref, 'asker_instance_id', q.asker_instance_id, 'text', q.text
        )) FROM open_questions q), '[]'::jsonb) AS open_questions`,
    values: [spaceId, channelId, attention.map((item) => item.subject_id), holderUserId ?? null],
    maxRows: 1,
  }))[0];
  if (!row && options?.optionalOnEmptyRow) return undefined;
  if (Number(row?.recipient_count ?? 0) > 10_000) throw new MessageAuthorityError(
    "live_recipient_limit_exceeded", 503, "Live recipients exceed 10000",
  );
  const recipientUserIds = Array.isArray(row?.recipient_user_ids)
    ? row.recipient_user_ids.map((id) => String(id)) : [];
  const instanceOwnerUserIds = Array.isArray(row?.instance_owner_user_ids)
    ? row.instance_owner_user_ids.map((id) => String(id)) : [];
  if (instanceOwnerUserIds.length > 512) throw new MessageAuthorityError(
    "live_recipient_limit_exceeded", 503, "Active Run owners exceed 512",
  );
  const recipientSet = new Set(recipientUserIds);
  const notifications = new Map<string, Record<string, unknown>>();
  const notified = attention.filter((item) => recipientSet.has(item.subject_id.slice("user:".length)));
  const summaries = new Map((Array.isArray(row?.attention_summaries) ? row.attention_summaries : []).map((summary) => {
    const at = iso(summary.created_at) ?? String(summary.created_at);
    return [summary.subject_id, { channelId, unreadAttentionCount: Number(summary.unread_count), lastAttentionAt: at,
      lastMessageId: summary.message_id, lastMessageSequence: Number(summary.timeline_sequence),
      primaryTriggerKind: summary.kind,
      triggerKinds: ["broadcast", "mention", "reply"].filter((kind) => summary.kinds.includes(kind)), updatedAt: at }];
  }));
  for (const item of notified) {
    const attentionSummary = summaries.get(item.subject_id);
    notifications.set(item.subject_id.slice("user:".length), { userId: item.subject_id.slice("user:".length),
      notification: { reason: item.kind, ...(attentionSummary ? { attention: attentionSummary } : {}) } });
  }
  const openQuestionsByInstance: Record<string, { requestRef: string; text: string }[]> | undefined =
    holderUserId && instanceOwnerUserIds.length > 0 && Array.isArray(row?.open_questions)
      ? (() => {
          const byAsker: Record<string, { requestRef: string; text: string }[]> = {};
          for (const q of row.open_questions) {
            const asker = typeof q?.asker_instance_id === "string" ? q.asker_instance_id.trim() : "";
            const requestRef = typeof q?.request_ref === "string" ? q.request_ref.trim() : "";
            if (!asker || !requestRef) continue;
            const list = (byAsker[asker] ??= []);
            if (list.length < 5) {
              list.push({ requestRef, text: String(q.text ?? "").replace(/\s+/gu, " ").trim().slice(0, 120) });
            }
          }
          return byAsker;
        })()
      : undefined;
  return {
    recipientUserIds,
    recipientNotifications: [...notifications.values()],
    instanceOwnerUserIds,
    ...(openQuestionsByInstance !== undefined ? { openQuestionsByInstance } : {}),
  };
}

export interface MessageLiveRouting {
  recipientUserIds: string[];
  recipientNotifications: Record<string, unknown>[];
  /** Owners of the Channel's active Runs: the cells its Agent Instances are reached in. */
  instanceOwnerUserIds: string[];
  /** Open question cards waiting on the sending/editing Human, read in the same transaction when available. */
  openQuestionsByInstance?: Record<string, { requestRef: string; text: string }[]>;
}

/** Who a live delivery about a Channel is for: its readers and the owners of its active Runs. */
export interface ChannelLiveAudience {
  recipientUserIds: string[];
  instanceOwnerUserIds: string[];
}

interface MessagePublishRow extends QueryResultRow {
  channel_id: string | null;
  accepted: boolean;
  result_json: Record<string, unknown> | null;
  sequence_confirmed: boolean;
}

function publishedResult(
  admission: MessagePublishRow | undefined,
  billing: SpaceBillingPolicy,
  input: { billable: boolean; now: string },
): Record<string, unknown> {
  if (!admission) throw new MessageAuthorityError(
    "billing_admission_unavailable", 500, "Message billing admission is unavailable",
  );
  if (input.billable) {
    const { channel_id: _channel, accepted: _accepted, result_json: _result, sequence_confirmed: _confirmed,
      ...row } = admission;
    const rejection = billing.message.rejection(row, { now: input.now });
    if (rejection) throw new MessageAuthorityError(
      rejection.code, rejection.status, rejection.message, rejection.retryable ?? false,
    );
  }
  if (!admission.result_json) throw new MessageAuthorityError(
    "message_receipt_unavailable", 500, "Message receipt is unavailable",
  );
  const notice = input.billable ? billing.message.notice?.(admission) : null;
  // The notice is this commit's alone: it is not part of the stored receipt,
  // so a replay of the same command never repeats it.
  return notice ? { ...admission.result_json, billingNotice: notice } : admission.result_json;
}

function serializeMessage(row: MessageRow): Record<string, unknown> {
  return {
    ...serializeMessageRow(row, iso),
    payloadRef: row.payload_kind === "redacted" ? "" : row.payload_ref,
    ...(row.tombstone_sender ? { tombstoneSender: row.tombstone_sender } : {}),
  };
}

function serializeThreadSummary(row: ThreadSummaryRow): Record<string, unknown> {
  return {
    channelId: row.thread_channel_id,
    updatedAt: iso(row.thread_updated_at),
    replyCount: Number(row.reply_count),
    replies: row.reply_rows.map(serializeMessage),
  };
}

export interface MessageSearchCandidatesInput {
  requestId: string;
  spaceId: string;
  principal: MessagePrincipal;
  /** Continue strictly after (older than) this search rank. */
  beforeRank?: string;
  /** Only this Channel and its threads. */
  channelId?: string;
  /** Only messages this author wrote; an Agent is matched by its sender name. */
  authorKind?: "user" | "agent";
  authorId?: string;
  limit: number;
}

export interface MessageSearchCandidate {
  messageId: string;
  channelId: string;
  timelineSequence: number;
  entityVersion: number;
  searchRankSequence: string;
  authorKind: string;
  authorId: string;
  payloadBundleBase64: string | null;
  legacyBody: string | null;
  /** File names on the message, so Ctrl+F can find an attachment. */
  attachmentNames: string[];
  sentAt: string;
}

function attachmentNamesOf(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const names: string[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const name = (item as { name?: unknown }).name;
    if (typeof name === "string" && name.trim()) names.push(name);
  }
  return names;
}

export interface MessageOutlineCandidatesInput {
  requestId: string;
  spaceId: string;
  channelId: string;
  principal: MessagePrincipal;
  resolvedPlacement?: SpacePlacement;
  limit?: number;
}

export interface MessageOutlineCandidate {
  messageId: string;
  timelineSequence: number;
  position: string | null;
  authorKind: string;
  messageKind: string;
  payloadBundleBase64: string | null;
  legacyBody: string | null;
}

export interface MessageHistoryInput {
  requestId: string;
  spaceId: string;
  channelId: string;
  principal: MessagePrincipal;
  before?: string;
  beforeSequence?: number;
  afterSequence?: number;
  /** Read order: `"sequence"` (default, chronological) or `"position"` (document order). */
  order?: "sequence" | "position";
  beforePosition?: string;
  beforeMessageId?: string;
  afterPosition?: string;
  afterMessageId?: string;
  limit?: number;
  /** Only messages this kind of sender wrote: the last thing a person said, above a run of Agent replies. */
  authorKind?: "user" | "agent" | "app";
  /** The Space placement the caller resolved together with the Channel's
   *  route. It only selects the shard; the read still takes the fence. */
  resolvedPlacement?: SpacePlacement;
}

export interface MessageHistoryPage {
  messages: Record<string, unknown>[];
  hasMore: boolean;
  principalAckedSequence: number;
  principalFreshInkReadState?: ChannelFreshInkReadState;
  contentRevision: number;
  historyHeadSequence: number;
}

type HistoryPageRow = QueryResultRow & {
  history_authorized: boolean | null;
  acknowledged_sequence: string | number | null;
  cursor_updated_at: Date | string | null;
  fresh_ink_seen_at: Date | string | null;
  fresh_ink_seen_blocks: unknown;
  content_revision: string | number | null;
  history_head_sequence: string | number | null;
  message_id: string | null;
  thread_channel_id: string | null;
  thread_updated_at: Date | string | null;
  reply_count: string | number | null;
  reply_rows: MessageRow[] | null;
};

/** A placement serves reads only while active on a shard; anything else is retryable unavailability. */
function activeMessagePlacement(spaceId: string, placement: SpacePlacement): SpacePlacement {
  if (placement.spaceId !== spaceId || placement.state !== "active" || !placement.shardId) {
    throw new MessageAuthorityError("space_placement_unavailable", 503, "Space placement is unavailable", true);
  }
  return placement;
}

export class PostgresMessageRepository {
  private readonly placements: PostgresSpacePlacementDirectory;

  constructor(
    private readonly database: AuthorityDatabase,
    private readonly ownsRequestSession = false,
    private readonly billing: SpaceBillingPolicy = spaceBilling,
  ) {
    this.placements = new PostgresSpacePlacementDirectory(database);
  }

  private async placement(
    requestId: string,
    operation: string,
    spaceId: string,
    supplied?: PostgresMessagePlacement,
  ) {
    if (supplied) {
      const suppliedSpaceId = bounded(supplied.spaceId, "placement.spaceId");
      const suppliedShardId = bounded(supplied.shardId, "placement.shardId");
      if (suppliedSpaceId !== spaceId ||
          !Number.isSafeInteger(supplied.placementEpoch) || supplied.placementEpoch < 1) {
        throw new MessageAuthorityError(
          "space_placement_unavailable", 503, "Space placement is unavailable", true,
        );
      }
      return {
        spaceId,
        shardId: suppliedShardId,
        placementEpoch: supplied.placementEpoch,
        state: "active" as const,
        targetShardId: null,
      };
    }
    const placement = await this.placements.resolve({ requestId, operation }, spaceId);
    if (placement.state !== "active" || !placement.shardId) {
      throw new MessageAuthorityError("space_placement_unavailable", 503, "Space placement is unavailable", true);
    }
    return placement;
  }

  /** Runs `work` in one transaction on the Space's placement. */
  private async inSpace<T>(requestId: string, operation: string, spaceId: string,
    work: (transaction: DatabaseTransaction) => Promise<T>,
    supplied?: PostgresMessagePlacement): Promise<T> {
    const { shardId, placementEpoch } = await this.placement(requestId, operation, spaceId, supplied);
    return this.database.transaction({ requestId, operation, placement: { spaceId, shardId, placementEpoch } }, work);
  }

  /** Runs `work` in one database-only transaction on the Space's placement, replaying once before COMMIT. */
  private async retryInSpace<T>(requestId: string, operation: string, spaceId: string,
    work: (transaction: DatabaseTransaction) => Promise<T>,
    supplied?: PostgresMessagePlacement): Promise<T> {
    const { shardId, placementEpoch } = await this.placement(requestId, operation, spaceId, supplied);
    return retryTransactionBeforeCommit(
      this.database,
      { requestId, operation, placement: { spaceId, shardId, placementEpoch } },
      work,
    );
  }

  /**
   * Runs `apply` on the message a mutation names, locked and still at the
   * version its caller saw, unless the same command already committed.
   */
  private mutateMessage(mutation: MessageMutation, operation: string, commandKind: string,
    access: MessageMutationAccess,
    apply: (transaction: DatabaseTransaction, candidate: MutableMessageRow) => Promise<Record<string, unknown>>,
  ): Promise<Record<string, unknown>> {
    const { requestId, spaceId, channelId, messageId, principal, commandId, requestDigest } = mutation;
    return this.retryInSpace(requestId, operation, spaceId, async (transaction) => {
      const replay = await mutationReplay(transaction, { spaceId, commandId, commandKind, requestDigest });
      if (replay) return replay;
      const candidate = await mutableMessage(transaction, { spaceId, channelId, messageId, principal }, true, access);
      if (Number(candidate.entity_version) !== mutation.expectedVersion) throw new MessageAuthorityError(
        "message_version_conflict", 409, "Message version changed",
      );
      return apply(transaction, candidate);
    });
  }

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
    const placement = await this.placement(
      requestId, "message.prepare-append", spaceId, input.placement,
    );
    return this.database.transaction({
      requestId, operation: "message.prepare-append",
      placement: { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
    }, async (transaction) => {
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
    });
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
    const placement = await this.placement(
      requestId, "message.reserve-sequence", spaceId, input.placement,
    );
    return this.database.transaction({
      requestId, operation: "message.reserve-sequence",
      placement: { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
    }, async (transaction) => {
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
    });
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
          return preflight.result_json;
        }
        requireAuthorizedChannel(preflight.channel_authorized, messageCapabilityError);
        if (!preflight.channel_id || !preflight.channel_mode) throw new MessageAuthorityError(
          "postgres_fact_invalid", 500, "Authorized Channel facts are unavailable",
        );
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
        if (!replied[0] || (replied[0].author_kind !== "user" && replied[0].author_kind !== "agent")) {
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
        const replySubjectId = `${replied[0].author_kind}:${replied[0].author_id}`;
        if (replySubjectId !== `${senderKind}:${senderId}` && !targets.has(replySubjectId)) {
          targets.set(replySubjectId, "reply");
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
        // Serialize positioned appends against channel moves so concurrent
        // `under:X` appends and `move X under:P` cannot create two-level nesting.
        // Plain tail appends do not acquire this lock.
        await lockChannelMoves(transaction, spaceId, channelId);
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
              activity_at=GREATEST(COALESCE(activity_at,updated_at),$6::timestamptz)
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
    return this.database.transaction({ requestId,operation: "message.reconcile-append",placement: {
      spaceId,shardId: placement.shardId,placementEpoch: placement.placementEpoch } }, async transaction => {
      if (dingtalkEffect) await authorizeDingTalkEffect(transaction,dingtalkEffect.authority,{
        kind: "channel",id: dingtalkEffect.authority.destination.id,channelId: dingtalkEffect.authority.destination.channelId,
        spaceId,shardId: placement.shardId,effectId: commandId,
        authorityRootUserId: dingtalkEffect.authority.destination.authorityRootUserId,bodyHash: dingtalkEffect.bodyHash });
      const replay = await mutationReplay(transaction, {
        spaceId, commandId, commandKind: "message-append", requestDigest,
      }, "message_append_reconcile_v1");
      if (dingtalkEffect) await finishDingTalkEffect(transaction,dingtalkEffect.authority);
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
    const placement = await this.placement(requestId, "message.http-append-receipt", spaceId);
    return this.database.transaction({ requestId, operation: "message.http-append-receipt",
      placement: { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch } }, async (tx) => {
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

  async mutationCandidate(input: {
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
    return this.inSpace(requestId, "message.mutation-candidate", spaceId, async (transaction) => {
      const row = await mutableMessage(
        transaction, { spaceId, channelId, messageId, principal }, false, access, input.includeDeleted,
      );
      await hydrateTombstoneSenders(transaction, spaceId, [row]);
      return serializeMessage(row);
    });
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
      let authorizedSelections: Awaited<ReturnType<typeof authorizeMessageInvocationSelections>> | undefined;
      if (input.invocationSelections !== undefined) {
        const normalizedSelections = input.invocationSelections && typeof input.invocationSelections === "object" && !Array.isArray(input.invocationSelections)
          ? { ...(input.invocationSelections as Record<string, unknown>), sourceRevision: entityVersion }
          : input.invocationSelections;
        authorizedSelections = await authorizeMessageInvocationSelections(transaction, {
          spaceId, channelId, principal, body: nextBodyText, bodyHash,
          revision: entityVersion, selections: normalizedSelections,
        });
      }
      const wantsLaunch = principal.kind === "user" && input.launch === true && (
        authorizedSelections !== undefined || messageSummons(nextBodyText)
      );
      if (wantsLaunch && authorizedSelections === undefined) {
        await requireChannelCapability(transaction, {
          spaceId, channelId, principal, capability: "runtime_new_work",
          error: (failure) => new MessageAuthorityError(failure.code, failure.status, failure.message),
        });
      }
      const agentInvocationTargetsJson = wantsLaunch
        ? JSON.stringify({
            entityVersion,
            bodyHash,
            targets: [],
            ...(authorizedSelections ? { selections: authorizedSelections } : {}),
            launch: true,
            editorUserId: principal.id,
          })
        : undefined;
      await applyMessageEditRowUpdate(transaction, {
        spaceId, channelId, messageId, expectedVersion, entityVersion,
        bodyHash, senderSnapshotDigest, recordDigest, now, prepared: input.prepared,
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
      const allowInsertRecoveryOps =
        input.settleRecoveryOpIds !== false
        && (input.previousBody === undefined || input.nextBody === undefined || input.previousBody !== input.nextBody);
      const settledRecoveryOpIds = normalizedRecoveryOpIds.length > 0
        ? (allowInsertRecoveryOps
            ? await recordSettledDocumentRecoveryOps(transaction, {
                spaceId,
                docId: messageId,
                opIds: normalizedRecoveryOpIds,
                appliedVersion: entityVersion,
              })
            : await querySettledDocumentRecoveryOps(transaction, {
                spaceId,
                docId: messageId,
                opIds: normalizedRecoveryOpIds,
              }))
        : undefined;
      const result = {
        messageId, channelId, sequence: Number(candidate.timeline_sequence), entityVersion,
        editedAt: now, committedAt: now, bodyHash, senderSnapshotDigest, recordDigest,
        ...(settledRecoveryOpIds && settledRecoveryOpIds.length > 0 ? { settledRecoveryOpIds } : {}),
      };
      const contentRevision = await finalizeMutation(transaction, {
        spaceId, channelId, messageId, commandId, commandKind: "message-edit", requestDigest,
        entityVersion, mutationKind: "edit", mutation: { recordDigest }, principal, result, now,
        ...(input.bumpContentRevision === false ? { bumpContentRevision: false } : {}),
      });
      const liveRouting = await optionalMutationLiveRouting(
        transaction, spaceId, channelId, principal, input.includeLiveRouting,
      );
      return {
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
        text: `UPDATE data.messages
          SET position = $4, parent_message_id = $5, moved_at = $6, updated_at = $6,
              invocation_input_version = COALESCE(invocation_input_version, entity_version),
              entity_version = entity_version + 1
          WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
          RETURNING *`,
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
          text: `UPDATE data.messages
            SET position = $4, moved_at = $5, updated_at = $5,
                invocation_input_version = COALESCE(invocation_input_version, entity_version),
                entity_version = entity_version + 1
            WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
            RETURNING *`,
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
        text: `UPDATE data.messages
          SET position = $4, parent_message_id = $5, moved_at = $6, updated_at = $6,
              invocation_input_version = COALESCE(invocation_input_version, entity_version),
              entity_version = entity_version + 1
          WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
          RETURNING *`,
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
          text: `UPDATE data.messages
            SET position = $4, moved_at = $5, updated_at = $5,
                invocation_input_version = COALESCE(invocation_input_version, entity_version),
                entity_version = entity_version + 1
            WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
            RETURNING *`,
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
  async applyDocumentPatchBatch(
    input: PostgresDocumentPatchBatchInput,
  ): Promise<PostgresDocumentPatchBatchResult> {
    const scope = messageScope(input);
    const { requestId, spaceId, channelId, principal } = scope;
    const commandId = bounded(input.commandId, "commandId");
    const requestDigest = digest(input.requestDigest, "requestDigest");
    if (!Array.isArray(input.operations) || input.operations.length === 0) {
      throw new MessageAuthorityError("invalid_command", 400, "Document patch requires at least one operation");
    }
    const normalizedOps = input.operations.map((op) => ({
      ...op,
      messageId: bounded(op.messageId, "messageId"),
      expectedEntityVersion: positive(op.expectedEntityVersion, "expectedEntityVersion"),
    }));
    const seenIds = new Set<string>();
    for (const op of normalizedOps) {
      if (seenIds.has(op.messageId)) {
        throw new MessageAuthorityError("invalid_command", 400, "Document patch operations must target distinct messages");
      }
      seenIds.add(op.messageId);
    }
    const lockOrder = normalizedOps.slice().sort((left, right) => left.messageId.localeCompare(right.messageId));
    return this.retryInSpace(requestId, "message.document-patch", spaceId, async (transaction) => {
      const replay = await mutationReplay(transaction, {
        spaceId, commandId, commandKind: "message-document-patch", requestDigest,
      });
      if (replay) return replay as unknown as PostgresDocumentPatchBatchResult;

      const lockedCandidates = new Map<string, MutableMessageRow>();
      for (const op of lockOrder) {
        const access: MessageMutationAccess = op.kind === "edit"
          ? MESSAGE_MUTATION_ACCESS["edit-message"]
          : op.escalatedAuthorOnly === true
            ? "author"
            : MESSAGE_MUTATION_ACCESS["recall-message"];
        const candidate = await mutableMessage(
          transaction,
          { spaceId, channelId, messageId: op.messageId, principal },
          true,
          access,
        );
        if (Number(candidate.entity_version) !== op.expectedEntityVersion) {
          throw new MessageAuthorityError("message_version_conflict", 409, "Message version changed");
        }
        if (op.kind === "edit" && (candidate.recalled_at !== null || candidate.payload_bundle_base64 === null)) {
          throw new MessageAuthorityError("message_not_editable", 409, "Message cannot be edited");
        }
        lockedCandidates.set(op.messageId, candidate);
      }

      const batchCommittedAt = new Date().toISOString();
      const opResults: Record<string, unknown>[] = [];
      for (const op of normalizedOps) {
        const candidate = lockedCandidates.get(op.messageId)!;
        const expectedVersion = op.expectedEntityVersion;
        const entityVersion = expectedVersion + 1;
        const now = op.kind === "edit"
          ? timestamp(op.editedAt, "editedAt")
          : op.occurredAt === undefined ? batchCommittedAt : timestamp(op.occurredAt, "occurredAt");
        let result: Record<string, unknown>;
        let mutationPayload: Record<string, unknown>;
        let nextBody: string | null = null;
        let nextPayloadBundleBase64: string | null = null;
        let nextContentHash: string;

        if (op.kind === "edit") {
          const { bodyHash, recordDigest, senderSnapshotDigest } = preparedDigests(op.prepared);
          await applyMessageEditRowUpdate(transaction, {
            spaceId, channelId, messageId: op.messageId, expectedVersion, entityVersion,
            bodyHash, senderSnapshotDigest, recordDigest, now, prepared: op.prepared,
          });
          nextBody = op.nextBody ?? null;
          nextPayloadBundleBase64 = op.prepared.payloadBundleBase64;
          nextContentHash = bodyHash;
          mutationPayload = { recordDigest };
          result = {
            kind: "edit",
            messageId: op.messageId,
            channelId,
            sequence: Number(candidate.timeline_sequence),
            entityVersion,
            editedAt: now,
            committedAt: now,
            bodyHash,
            senderSnapshotDigest,
            recordDigest,
          };
        } else {
          const redactedContentHash = digest(op.redactedContentHash, "redactedContentHash");
          await applyMessageTombstoneRowUpdate(transaction, {
            spaceId, channelId, messageId: op.messageId, expectedVersion, entityVersion,
            kind: "recall", now, redactedContentHash,
          });
          nextContentHash = redactedContentHash;
          mutationPayload = { redacted: true };
          result = {
            kind: "recall",
            messageId: op.messageId,
            channelId,
            spaceId,
            visibilityScopeId: channelVisibilityScope({ mode: candidate.channel_mode, channelId, spaceId }),
            sequence: Number(candidate.timeline_sequence),
            entityVersion,
            committedAt: now,
            recalledAt: now,
          };
        }
        if (op.recordBlockRevision === true) {
          await recordMessageBlockRevision(
            transaction,
            { spaceId, channelId, messageId: op.messageId, expectedVersion, principal },
            candidate,
            {
              entityVersion,
              kind: op.kind,
              previousBody: op.previousBody ?? null,
              nextBody,
              nextPayloadBundleBase64,
              nextContentHash,
              sourceExecutionId: op.sourceExecutionId ?? null,
              now,
            },
          );
        }
        await recordMessageMutationAndOutbox(transaction, {
          spaceId, channelId, messageId: op.messageId, entityVersion,
          mutationKind: op.kind, mutation: mutationPayload, principal, result, now,
        });
        opResults.push(result);
      }

      const contentRevision = await bumpChannelContentRevision(transaction, {
        name: "message_mutation_content_revision_v2",
        spaceId,
        channelId,
        delta: 1,
        now: batchCommittedAt,
      });
      const storedReceipt: PostgresDocumentPatchBatchResult = {
        channelId,
        spaceId,
        committedAt: batchCommittedAt,
        ...(contentRevision !== undefined ? { contentRevision } : {}),
        operations: opResults,
      };
      await storeSpaceCommandReplay(transaction, "message_mutation_idempotency_write_v1", {
        spaceId,
        commandId,
        commandKind: "message-document-patch",
        requestDigest,
        result: storedReceipt as unknown as Record<string, unknown>,
        commitSequence: null,
        at: batchCommittedAt,
        ttlMs: IDEMPOTENCY_TTL_MS,
      });
      const liveRouting = await optionalMutationLiveRouting(
        transaction, spaceId, channelId, principal, input.includeLiveRouting,
      );
      return {
        ...storedReceipt,
        ...(liveRouting !== undefined ? { liveRouting } : {}),
      };
    });
  }

  /**
   * Read per-block content revision history (`data.block_revisions`) after
   * enforcing read capability on both the viewing Channel and the block's
   * `home_container_id` (design §2.2).
   */
  async listBlockRevisions(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    blockId: string;
    principal: MessagePrincipal;
    limit?: number;
  }): Promise<{
    blockId: string;
    channelId: string;
    homeContainerId: string;
    currentVersion: number;
    recalledAt: string | null;
    revisions: BlockRevisionRecord[];
  }> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    const blockId = bounded(input.blockId, "blockId");
    const limit = Math.min(Math.max(1, Math.trunc(input.limit ?? 20)), 50);
    return this.inSpace(requestId, "message.block-revisions", spaceId, async (transaction) => {
      const { row, homeContainerId } = await readReadableChannelBlockRow(transaction, {
        spaceId,
        channelId,
        blockId,
        principal,
      });
      const revisions = await listStoredBlockRevisions(transaction, { spaceId, blockId, limit });
      return {
        blockId,
        channelId,
        homeContainerId,
        currentVersion: Number(row.entity_version),
        recalledAt: iso(row.recalled_at),
        revisions,
      };
    });
  }

  /**
   * Authoritatively queries which client recovery operation IDs have already
   * been atomically settled in PostgreSQL (`data.document_settled_ops`) for
   * this block, gated by `message_content_read` access on the viewing and
   * home Containers.
   */
  async listSettledDocumentOpIds(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    blockId: string;
    principal: MessagePrincipal;
    opIds: readonly string[];
  }): Promise<{
    blockId: string;
    channelId: string;
    currentVersion: number;
    settledRecoveryOpIds: string[];
  }> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    const blockId = bounded(input.blockId, "blockId");
    const opIds = normalizeDocumentRecoveryOpIds(input.opIds);
    return this.inSpace(requestId, "message.settled-ops", spaceId, async (transaction) => {
      const { row } = await readReadableChannelBlockRow(transaction, {
        spaceId,
        channelId,
        blockId,
        principal,
      });
      const settledRecoveryOpIds = opIds.length > 0
        ? await querySettledDocumentRecoveryOps(transaction, { spaceId, docId: blockId, opIds })
        : [];
      return {
        blockId,
        channelId,
        currentVersion: Number(row.entity_version),
        settledRecoveryOpIds,
      };
    });
  }

  /**
   * Preflight a one-step block content undo: verifies read access on the
   * viewing Channel, write permission on `home_container_id` (plus author/admin
   * check for `turn` blocks), and returns the immediate prior revision.
   */
  async readBlockUndoTarget(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    blockId: string;
    principal: MessagePrincipal;
    targetRevision?: number;
  }): Promise<{
    candidate: Record<string, unknown>;
    homeContainerId: string;
    currentVersion: number;
    currentRevision: BlockRevisionRecord | null;
    targetRevision: BlockRevisionRecord | null;
  }> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    const blockId = bounded(input.blockId, "blockId");
    return this.inSpace(requestId, "message.block-undo-preflight", spaceId, async (transaction) => {
      const row = await mutableMessage(
        transaction,
        { spaceId, channelId, messageId: blockId, principal },
        false,
        MESSAGE_MUTATION_ACCESS["block-undo"],
      );
      assertRecallUndoAuthor(row, principal);
      const homeContainerId = typeof row.home_container_id === "string" && row.home_container_id.length > 0
        ? row.home_container_id
        : row.channel_id;
      if (homeContainerId !== channelId) {
        await requireChannelCapability(transaction, {
          spaceId,
          channelId: homeContainerId,
          principal,
          capability: "message_active_command_preflight",
          error: () => new MessageAuthorityError(
            "forbidden",
            403,
            "Principal lacks write permission on block home container",
          ),
        });
      }
      const limit = input.targetRevision !== undefined ? 50 : 2;
      const revisions = await listStoredBlockRevisions(transaction, { spaceId, blockId, limit });
      const currentRevision = revisions[0] ?? null;
      const targetRevision = input.targetRevision !== undefined
        ? revisions.find((rev) => rev.revision === input.targetRevision) ?? null
        : revisions[1] ?? null;
      return {
        candidate: serializeMessageRow(row, iso),
        homeContainerId,
        currentVersion: Number(row.entity_version),
        currentRevision,
        targetRevision,
      };
    });
  }

  /**
   * Revert one block's content by one step to `targetRevisionNumber` under a
   * row lock, rechecking `home_container_id` write permission and rejecting
   * concurrent edits (`block_undo_conflict`, 409) instead of overwriting them.
   */
  async undoBlockRevision(input: PostgresMessageMutationBase & {
    prepared: PreparedPostgresMessageRecord;
    restoredAt: string;
    targetRevisionNumber: number;
    previousBody: string | null;
    restoredBody: string | null;
  }): Promise<Record<string, unknown>> {
    const mutation = messageMutation(input);
    const { spaceId, channelId, principal, commandId, messageId, expectedVersion, requestDigest } = mutation;
    const now = timestamp(input.restoredAt, "restoredAt");
    return this.inSpace(mutation.requestId, "message.block-undo", spaceId, async (transaction) => {
      const replay = await mutationReplay(transaction, {
        spaceId, commandId, commandKind: "message-undo", requestDigest,
      });
      if (replay) return replay;
      const candidate = await mutableMessage(
        transaction,
        { spaceId, channelId, messageId, principal },
        true,
        MESSAGE_MUTATION_ACCESS["block-undo"],
      );
      assertRecallUndoAuthor(candidate, principal);
      const homeContainerId = typeof candidate.home_container_id === "string" && candidate.home_container_id.length > 0
        ? candidate.home_container_id
        : candidate.channel_id;
      if (homeContainerId !== channelId) {
        await requireChannelCapability(transaction, {
          spaceId,
          channelId: homeContainerId,
          principal,
          capability: "message_active_command",
          error: () => new MessageAuthorityError(
            "forbidden",
            403,
            "Principal lacks write permission on block home container",
          ),
        });
      }
      if (Number(candidate.entity_version) !== expectedVersion) {
        throw new MessageAuthorityError(
          "block_undo_conflict",
          409,
          `Block ${messageId} was concurrently modified (current v${candidate.entity_version}, expected v${expectedVersion})`,
        );
      }
      const entityVersion = expectedVersion + 1;
      const { bodyHash, recordDigest, senderSnapshotDigest } = preparedDigests(input.prepared);
      const updated = await transaction.query({
        name: "message_block_undo_update_v1",
        text: `UPDATE data.messages SET entity_version = $4, invocation_input_version = $4,
            content_hash = $5, payload_kind = 'hot-inline', payload_ref = $16,
            edited_at = $6, recalled_at = NULL, updated_at = $6, codec_id = $7,
            payload_schema_version = $8, field_presence_base64 = $9, payload_bundle_base64 = $10,
            body_hash = $5, sender_snapshot_digest = $11, record_digest = $12,
            record_encoded_bytes = $13, preview_json = $15::jsonb
          WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
            AND entity_version = $14 RETURNING message_id`,
        values: [
          spaceId, channelId, messageId, entityVersion, bodyHash, now,
          input.prepared.codecId, input.prepared.payloadSchemaVersion,
          input.prepared.fieldPresenceBase64, input.prepared.payloadBundleBase64,
          senderSnapshotDigest, recordDigest, input.prepared.recordEncodedBytes,
          expectedVersion, storedMessagePreview(input.prepared.preview),
          `inline:${bodyHash}`,
        ],
        maxRows: 1,
      });
      requireMessageUpdate(updated);
      await recordMessageBlockRevision(transaction, mutation, candidate, {
        entityVersion, kind: "restore",
        previousBody: input.previousBody,
        nextBody: input.restoredBody,
        nextPayloadBundleBase64: input.prepared.payloadBundleBase64,
        nextContentHash: bodyHash,
        basedOnRevision: input.targetRevisionNumber, now,
      });
      const result = {
        messageId,
        channelId,
        homeContainerId,
        sequence: Number(candidate.timeline_sequence),
        entityVersion,
        restoredFromRevision: input.targetRevisionNumber,
        editedAt: now,
        committedAt: now,
        bodyHash,
        senderSnapshotDigest,
        recordDigest,
      };
      const contentRevision = await finalizeMutation(transaction, {
        spaceId, channelId, messageId, commandId, commandKind: "message-undo", requestDigest,
        entityVersion, mutationKind: "edit",
        mutation: { restoredFromRevision: input.targetRevisionNumber, recordDigest },
        principal, result, now,
      });
      return contentRevision !== undefined ? { ...result, contentRevision } : result;
    });
  }

  async mutateCollection(input: PostgresMessageCollectionMutation): Promise<Record<string, unknown>> {
    const mutation = messageMutation(input);
    const { spaceId, channelId, principal, commandId, messageId, expectedVersion, requestDigest } = mutation;
    const commandKind = input.kind === "document-comment"
      ? ("document-comment-annotation" as const)
      : (`message-${input.kind}` as const);
    const access = MESSAGE_MUTATION_ACCESS[commandKind];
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
              ) INSERT INTO data.message_attention_revisions
                (space_id,subject_id,channel_id,revision,updated_at)
              SELECT $1,$2,$3,1,$5 WHERE EXISTS (SELECT 1 FROM responded)
              ON CONFLICT (space_id,subject_id,channel_id) DO UPDATE SET
                revision=data.message_attention_revisions.revision+1,
                updated_at=EXCLUDED.updated_at`,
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
          const docCommentNamespace = "xmatrix.doc_comment.v1";
          if (index >= 0 && String(collection[index]!.namespace ?? "") !== docCommentNamespace) {
            throw new MessageAuthorityError("forbidden", 403, "Annotation belongs to another namespace");
          }
          const authorLabel = bounded(input.authorLabel, "authorLabel");
          result = await putMessageAnnotation(transaction, "message_annotation_upsert_v1", {
            spaceId, channelId, messageId, annotationId, namespace: docCommentNamespace, collection, index,
            authorUserId: principal.id, authorLabel, payload: input.payload, now,
          });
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
          if (input.action === "remove") {
            if (index < 0) throw new MessageAuthorityError(
              "annotation_not_found", 404, "Annotation not found",
            );
            collection.splice(index, 1);
            await transaction.query({
              name: "message_annotation_remove_v1",
              text: "DELETE FROM data.message_annotations WHERE space_id = $1 AND annotation_id = $2",
              values: [spaceId, annotationId], maxRows: 0,
            });
            result = { annotationId, messageId, channelId, removed: true };
          } else {
            const namespace = bounded(input.namespace, "namespace", 160);
            const authorLabel = bounded(input.authorLabel ?? principal.id, "authorLabel");
            const payload = input.payload ?? {};
            result = await putMessageAnnotation(transaction, "message_annotation_upsert_v1", {
              spaceId, channelId, messageId, annotationId, namespace, collection, index,
              authorUserId: principal.id, authorLabel, payload, now,
            });
          }
        }
      } else {
        column = "attachments_json";
        collection = structuredClone(candidate.attachments_json) as Record<string, unknown>[];
        if (input.action === "remove") {
          const attachmentId = bounded(input.attachmentId, "attachmentId");
          const index = collection.findIndex((entry) => entry.id === attachmentId);
          if (index < 0) throw new MessageAuthorityError(
            "message_attachment_not_found", 404, "Attachment not found",
          );
          collection.splice(index, 1);
          await transaction.query({
            name: "message_attachment_remove_v1",
            text: `DELETE FROM data.message_attachment_refs
              WHERE space_id = $1 AND message_id = $2 AND attachment_id = $3`,
            values: [spaceId, messageId, attachmentId], maxRows: 0,
          });
        } else {
          const sealed = input.sealedAttachments;
          if (!Array.isArray(sealed) || sealed.length < 1 || sealed.length > 10) {
            throw new MessageAuthorityError(
              "attachment_authority_invalid", 400, "Verified attachment receipts are required",
            );
          }
          const existing = new Set(collection.map((entry) => String(entry.id)));
          for (const attachment of sealed) {
            const attachmentId = bounded(attachment.id, "attachment.id");
            if (existing.has(attachmentId)) throw new MessageAuthorityError(
              "message_attachment_conflict", 409, "Attachment is already bound",
            );
            existing.add(attachmentId);
            const presentationResidual = Object.fromEntries(
              ["durationMs", "width", "height", "transcodingStatus"]
                .filter((key) => attachment[key] !== undefined)
                .map((key) => [key, attachment[key]]),
            );
            await transaction.query({
              name: "message_attachment_upsert_v1",
              text: `INSERT INTO data.message_attachment_refs
                (space_id, attachment_id, message_id, channel_id, owner_user_id, object_key,
                 content_hash, encoded_bytes, mime_type, name, presentation_residual_json,
                 version, created_at, updated_at)
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,1,$12,$12)`,
              values: [spaceId, attachmentId, messageId, channelId,
                input.attachmentOwnerUserId
                  ? bounded(input.attachmentOwnerUserId, "attachmentOwnerUserId")
                  : principal.kind === "user" ? principal.id : null,
                bounded(attachment.objectKey, "attachment.objectKey", 2_000),
                digest(attachment.contentHash, "attachment.contentHash"),
                positive(attachment.size, "attachment.size"),
                bounded(attachment.mimeType, "attachment.mimeType"),
                bounded(attachment.name, "attachment.name", 1_000),
                Object.keys(presentationResidual).length > 0
                  ? JSON.stringify(presentationResidual) : null,
                now], maxRows: 0,
            });
            collection.push(attachment);
          }
        }
        result = { messageId, channelId, attachments: collection };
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

  /**
   * Settle a questionnaire card once: answered by its person, or withdrawn by
   * the Instance that asked. The Hub's own annotation records the state and
   * the card's wait on its person ends with it, in one transaction. A card
   * that is already settled keeps its first state. Returns the card's state,
   * or null when it is gone or, for a withdrawal, not the asking Instance's.
   */
  async settleQuestionnaire(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    messageId: string;
    settlement: QuestionnaireState;
    /** A withdrawal names the Instance that asked; only its own card settles. */
    askedByInstanceId?: string;
    requestDigest: string;
  }): Promise<{ state: QuestionnaireState; changed: boolean } | null> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    const messageId = bounded(input.messageId, "messageId");
    const commandKind = "message-questionnaire-settle";
    const principal = { kind: "system" as const, id: "xmatrix" };
    return this.retryInSpace(requestId, commandKind, spaceId, async (transaction) => {
      const candidate = (await transaction.query<MutableMessageRow>({
        name: "message_questionnaire_candidate_v1",
        text: `SELECT m.* FROM data.messages m WHERE m.space_id = $1 AND m.channel_id = $2
          AND m.message_id = $3 AND m.deleted_at IS NULL AND m.recalled_at IS NULL
          LIMIT 1 FOR UPDATE`,
        values: [spaceId, channelId, messageId], maxRows: 1,
      }))[0];
      if (!candidate) return null;
      if (input.askedByInstanceId !== undefined &&
          (candidate.author_kind !== "agent" || candidate.author_id !== input.askedByInstanceId)) return null;
      const collection = structuredClone(candidate.annotations_json) as Record<string, unknown>[];
      const settled = questionnaireStateOf(collection);
      if (settled) return { state: settled, changed: false };
      const now = new Date().toISOString();
      const expectedVersion = Number(candidate.entity_version);
      const entityVersion = expectedVersion + 1;
      const annotationId = `questionnaire:${messageId}`.slice(0, 200);
      const annotation = await putMessageAnnotation(transaction, "message_questionnaire_annotation_upsert_v1", {
        spaceId, channelId, messageId, annotationId, namespace: QUESTIONNAIRE_STATE_ANNOTATION_NAMESPACE,
        collection, index: -1, authorUserId: SYSTEM_ANNOTATION_AUTHOR, authorLabel: "xMatrix",
        payload: input.settlement, now,
      });
      await writeMessageCollection(transaction, "message_questionnaire_collection_update_v1", {
        spaceId, channelId, messageId, column: "annotations_json", invocationInputVersion: null,
        collection, entityVersion, expectedVersion, now,
      });
      await finalizeMutation(transaction, {
        spaceId, channelId, messageId, entityVersion,
        requestDigest: digest(input.requestDigest, "requestDigest"),
        commandId: `questionnaire-settle:${messageId}:${entityVersion}`.slice(0, 200),
        commandKind, mutationKind: "annotation", mutation: annotation, principal,
        result: annotation, now,
      });
      // A settled card no longer waits on anyone.
      await transaction.query({
        name: "message_questionnaire_wait_end_v1",
        text: `WITH ended AS (
            UPDATE data.message_attention SET awaiting_response=FALSE
            WHERE space_id=$1 AND channel_id=$2 AND message_id=$3 AND awaiting_response
            RETURNING subject_id
          ) INSERT INTO data.message_attention_revisions
            (space_id,subject_id,channel_id,revision,updated_at)
          SELECT DISTINCT $1,subject_id,$2,1,$4::timestamptz FROM ended
          ON CONFLICT (space_id,subject_id,channel_id) DO UPDATE SET
            revision=data.message_attention_revisions.revision+1,
            updated_at=EXCLUDED.updated_at`,
        values: [spaceId, channelId, messageId, now], maxRows: 0,
      });
      return { state: input.settlement, changed: true };
    });
  }

  /**
   * Record a judgment the Hub made about a message, authored by `system`
   * rather than by any principal.
   * Only trusted Hub code calls this; public annotation writes may not use a
   * reserved `xmatrix.` namespace. Returns null when the message is gone,
   * recalled, or already carries this exact judgment.
   */
  async annotateAsSystem(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    messageId: string;
    namespace: string;
    annotationId: string;
    payload: Record<string, unknown>;
    requestDigest: string;
  }): Promise<Record<string, unknown> | null> {
    return this.patchSystemAnnotation({
      requestId: input.requestId,
      spaceId: input.spaceId,
      channelId: input.channelId,
      messageId: input.messageId,
      namespace: input.namespace,
      annotationId: input.annotationId,
      requestDigest: input.requestDigest,
      transform: () => input.payload,
    });
  }

  /**
   * Atomically read and rewrite one `system` annotation inside a single
   * `FOR UPDATE` transaction on `data.messages`, preventing concurrent
   * updates (such as two queued switches on the same message settling) from
   * overwriting each other with stale snapshots.
   */
  async patchSystemAnnotation(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    messageId: string;
    namespace: string;
    annotationId: string;
    requestDigest?: string;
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
    const commandKind = "message-system-annotation";
    const operation = "message.system-annotation";
    const principal = { kind: "system" as const, id: "xmatrix" };
    // Only database facts are recorded here; live publication follows outside
    // this boundary. A fresh attempt rechecks the message and its annotation.
    return this.retryInSpace(requestId, operation, spaceId, async (transaction) => {
      const rows = await transaction.query<MutableMessageRow>({
        name: "message_system_annotation_candidate_v1",
        text: `SELECT m.* FROM data.messages m WHERE m.space_id = $1 AND m.channel_id = $2
          AND m.message_id = $3 AND m.deleted_at IS NULL AND m.recalled_at IS NULL
          LIMIT 1 FOR UPDATE`,
        values: [spaceId, channelId, messageId], maxRows: 1,
      });
      const candidate = rows[0];
      if (!candidate) return null;
      const collection = structuredClone(candidate.annotations_json) as Record<string, unknown>[];
      const index = collection.findIndex((entry) => entry.id === annotationId);
      const previous = index >= 0 ? collection[index] : undefined;
      const previousPayload = previous?.payload && typeof previous.payload === "object" && !Array.isArray(previous.payload)
        ? previous.payload as Record<string, unknown>
        : undefined;
      const nextPayload = input.transform(previousPayload);
      if (!nextPayload) return null;
      if (previous && JSON.stringify(previous.payload) === JSON.stringify(nextPayload)) return null;
      const requestDigest = explicitDigest ?? await sha256Hex(JSON.stringify([namespace, messageId, nextPayload]));
      const now = new Date().toISOString();
      const expectedVersion = Number(candidate.entity_version);
      const entityVersion = expectedVersion + 1;
      const annotation = await putMessageAnnotation(transaction, "message_system_annotation_upsert_v2", {
        spaceId, channelId, messageId, annotationId, namespace, collection, index,
        authorUserId: SYSTEM_ANNOTATION_AUTHOR, authorLabel: "xMatrix", payload: nextPayload, now,
      });
      // A judgment about a message is not new input to whatever it invoked,
      // so unlike an author's annotation it leaves the invocation version alone.
      await writeMessageCollection(transaction, "message_system_annotation_collection_update_v1", {
        spaceId, channelId, messageId, column: "annotations_json", invocationInputVersion: null,
        collection, entityVersion, expectedVersion, now,
      });
      await finalizeMutation(transaction, {
        spaceId, channelId, messageId, requestDigest, entityVersion,
        commandId: `system-annotation:${annotationId}:${entityVersion}`.slice(0, 200),
        commandKind, mutationKind: "annotation", mutation: annotation, principal,
        result: annotation, now,
      });
      return annotation;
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
    return this.retryInSpace(requestId, "message.sender-repair", spaceId, async (transaction) => {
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
        const updated = await transaction.query({
          name: "message_sender_repair_update_v1",
          text: `UPDATE data.messages SET entity_version = $4, invocation_input_version = $4, updated_at = $5,
            field_presence_base64 = $6, payload_bundle_base64 = $7, body_hash = $8,
            sender_snapshot_digest = $9, record_digest = $10, record_encoded_bytes = $11,
            preview_json = $14::jsonb
            WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
              AND entity_version = $12 AND record_digest = $13 RETURNING message_id`,
          values: [spaceId, channelId, repair.messageId, nextVersion, repairedAt,
            prepared.fieldPresenceBase64, prepared.payloadBundleBase64,
            digest(prepared.bodyHash, "prepared.bodyHash"),
            digest(prepared.senderSnapshotDigest, "prepared.senderSnapshotDigest"),
            digest(prepared.recordDigest, "prepared.recordDigest"),
            positive(prepared.recordEncodedBytes, "prepared.recordEncodedBytes"),
            repair.expectedEntityVersion, repair.expectedRecordDigest,
            storedMessagePreview(prepared.preview)], maxRows: 1,
        });
        if (!updated[0]) throw new MessageAuthorityError(
          "sender_snapshot_repair_conflict", 409, "Agent sender message changed during repair",
        );
        const item = {
          messageId: repair.messageId,
          entityVersion: nextVersion,
          recordDigest: prepared.recordDigest,
          senderSnapshotDigest: prepared.senderSnapshotDigest,
        };
        repaired.push(item);
        await normalizeMessageCreateEvent(transaction, {
          spaceId, channelId, messageId: repair.messageId,
        });
        await transaction.query({
          name: "message_sender_repair_ledger_v1",
          text: `INSERT INTO data.message_mutations
            (space_id, channel_id, message_id, entity_version, mutation_kind, mutation_json,
             actor_kind, actor_id, occurred_at) VALUES ($1,$2,$3,$4,'edit',$5::jsonb,$6,$7,$8)`,
          values: [spaceId, channelId, repair.messageId, nextVersion,
            JSON.stringify({ senderSnapshotRepair: true, ...item }), principal.kind, principal.id,
            repairedAt], maxRows: 0,
        });
        await writeOutbox(transaction, {
          name: "message_sender_repair_outbox_v1",
          outboxId: `message:${spaceId}:${repair.messageId}:${nextVersion}`,
          spaceId,
          topic: "message",
          aggregateKind: "message",
          aggregateId: repair.messageId,
          aggregateSequence: nextVersion,
          payload: item,
          at: repairedAt,
        });
      }
      await transaction.query({
        name: "message_sender_repair_content_revision_v1",
        text: `INSERT INTO data.channel_content_counters
          (space_id, channel_id, content_revision, updated_at) VALUES ($1,$2,$3,$4)
          ON CONFLICT (space_id, channel_id) DO UPDATE SET
            content_revision = data.channel_content_counters.content_revision + EXCLUDED.content_revision,
            updated_at = EXCLUDED.updated_at`,
        values: [spaceId, channelId, repairs.length, repairedAt], maxRows: 0,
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
    requestId: string;
    commandId: string;
    requestDigest: string;
    spaceId: string;
    channelId: string;
    principal: MessagePrincipal;
    sequence?: number;
    messageId?: string;
    /** The reader has dealt with the mentions waiting on them here without replying. */
    responded?: boolean;
    /** With `responded`: the one message the reader answered (a card they decided), not everything read. */
    respondedMessageId?: string;
    /** Monotonic server timestamp (ISO UTC) of the newest Fresh Ink update seen across devices. */
    freshInkSeenAt?: string;
    /** Out-of-order single-block Fresh Ink acknowledgements `{ [blockId]: changeAtIso }`. */
    freshInkSeenBlocks?: Record<string, string>;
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
    // when a connection drops or hits a lock deadline before COMMIT (HUB-EZ).
    return this.retryInSpace(requestId, "message.acknowledge", spaceId, async (transaction) => {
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
        const attention = principal.kind !== "user" ? undefined : await remainingAttention(transaction, spaceId,
          channelId, `user:${principal.id}`, Number(replay.ackedSequence) || 0);
        return { ...replay, ...(attention ? { attention } : {}) };
      }
      const heads = await transaction.query<QueryResultRow & { sequence: string | number }>({
        name: "message_ack_head_v1",
        text: `SELECT COALESCE(MAX(timeline_sequence), 0) AS sequence FROM data.messages
          WHERE space_id = $1 AND channel_id = $2`,
        values: [spaceId, channelId], maxRows: 1,
      });
      const committedSequence = Number(heads[0]?.sequence ?? 0);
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
          text: `INSERT INTO data.message_attention_revisions
            (space_id, subject_id, channel_id, revision, updated_at) VALUES ($1,$2,$3,1,$4)
            ON CONFLICT (space_id, subject_id, channel_id) DO UPDATE SET
              revision = data.message_attention_revisions.revision + 1, updated_at = EXCLUDED.updated_at`,
          values: [spaceId, subjectId, channelId, now], maxRows: 0,
        });
      }
      const result = {
        subjectId, channelId, ackedSequence, advanced, committedSequence, version,
        updatedAt: nextReadAt,
        freshInkUpdated,
        freshInkReadState: mergedFreshInkState,
        ...(responded ? { responded } : {}),
      };
      await transaction.query({
        name: "message_ack_idempotency_write_v1",
        text: `INSERT INTO data.idempotency_keys
          (space_id, idempotency_key, command_kind, request_digest, result_json,
           commit_sequence, created_at, expires_at)
          VALUES ($1,$2,'message-acknowledge',$3,$4::jsonb,NULL,$5,$6)`,
        values: [spaceId, commandId, requestDigest, JSON.stringify(result), now,
          new Date(Date.parse(now) + IDEMPOTENCY_TTL_MS).toISOString()], maxRows: 0,
      });
      const attention = principal.kind !== "user" ? undefined
        : await remainingAttention(transaction, spaceId, channelId, subjectId, ackedSequence);
      return { ...result, ...(attention ? { attention } : {}) };
    });
  }

  async listAnnotations(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    principal: MessagePrincipal;
    namespace?: string;
    messageId?: string;
    afterCreatedAt?: string;
  }): Promise<{ annotations: Record<string, unknown>[]; cursor: null }> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    const namespace = input.namespace ? bounded(input.namespace, "namespace", 160) : null;
    const messageId = input.messageId ? bounded(input.messageId, "messageId") : null;
    const afterCreatedAt = input.afterCreatedAt
      ? timestamp(input.afterCreatedAt, "afterCreatedAt") : null;
    return this.inSpace(requestId, "message.annotations", spaceId, async (transaction) => {
      await messageChannelCapability(transaction, { spaceId, channelId, principal },
        "message_content_read");
      const rows = await transaction.query<QueryResultRow & {
        annotation_id: string; namespace: string; message_id: string | null;
        payload_json: Record<string, unknown>; author_user_id: string; author_label: string;
        version: string | number; created_at: Date | string; updated_at: Date | string;
      }>({
        // Channel-target rows are the retired Channel memory, kept as data
        // only; they are not annotations of a message.
        name: "message_annotations_list_v2",
        text: `SELECT annotation_id, namespace, message_id, payload_json, author_user_id,
            author_label, version, created_at, updated_at FROM data.message_annotations
          WHERE space_id = $1 AND channel_id = $2 AND target_kind <> 'channel'
            AND ($3::text IS NULL OR namespace = $3)
            AND ($4::text IS NULL OR message_id = $4)
            AND ($5::timestamptz IS NULL OR created_at > $5)
          ORDER BY created_at, annotation_id LIMIT 200`,
        values: [spaceId, channelId, namespace, messageId, afterCreatedAt], maxRows: 200,
      });
      return {
        annotations: rows.map((row) => ({
          id: row.annotation_id,
          namespace: row.namespace,
          target: { kind: "message", messageId: row.message_id },
          authorUserId: row.author_user_id,
          authorLabel: row.author_label,
          payload: row.payload_json,
          version: Number(row.version),
          createdAt: iso(row.created_at),
          updatedAt: iso(row.updated_at),
        })),
        cursor: null,
      };
    });
  }

  async attachmentAuthority(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    messageId: string;
    attachmentId: string;
    principal: MessagePrincipal;
    placement?: PostgresMessagePlacement;
  }): Promise<Record<string, unknown>> {
    const { requestId, spaceId, channelId, principal, messageId } = messageIdentity(input);
    const attachmentId = bounded(input.attachmentId, "attachmentId");
    const { shardId, placementEpoch } = await this.placement(
      requestId, "message.attachment-authority", spaceId, input.placement,
    );
    const rows = await this.database.transaction({
      requestId, operation: "message.attachment-authority", statement: "single_read",
      placement: { spaceId, shardId, placementEpoch },
    }, (transaction) => transaction.query<QueryResultRow & {
      channel_authorized: boolean;
      channel_metadata_json: Record<string, unknown> | null;
      source_channel_id: string | null;
      source_mode: string | null;
      object_key: string | null;
      content_hash: string | null;
      encoded_bytes: string | number | null;
      mime_type: string | null;
      name: string | null;
      presentation_residual_json: Record<string, unknown> | null;
      version: string | number | null;
    }>({
      name: "message_attachment_authority_v2",
      text: `WITH authority_input AS (
          SELECT $1::text AS space_id, $2::text AS channel_id,
            $5::text AS principal_kind, $6::text AS principal_id
        ), ${channelCapabilityCte({ capability: "message_content_read", inputCte: "authority_input" })},
        attachment_row AS (
          SELECT a.channel_id AS source_channel_id, c.mode AS source_mode, a.object_key,
            a.content_hash, a.encoded_bytes, a.mime_type, a.name,
            a.presentation_residual_json, a.version
          FROM data.message_attachment_refs a JOIN data.messages m
            ON m.space_id = a.space_id AND m.message_id = a.message_id
          JOIN data.channels c ON c.space_id = a.space_id AND c.channel_id = a.channel_id
          WHERE EXISTS (SELECT 1 FROM authorized_channel)
            AND a.space_id = $1 AND a.message_id = $3 AND a.attachment_id = $4
            AND m.deleted_at IS NULL AND m.recalled_at IS NULL LIMIT 1
        )
        SELECT COALESCE(granted.authorized, FALSE) AS channel_authorized,
          granted.metadata_json AS channel_metadata_json,
          att.source_channel_id, att.source_mode, att.object_key, att.content_hash,
          att.encoded_bytes, att.mime_type, att.name, att.presentation_residual_json, att.version
        FROM (SELECT 1) one
        LEFT JOIN authorized_channel granted ON TRUE
        LEFT JOIN attachment_row att ON TRUE`,
      values: [spaceId, channelId, messageId, attachmentId, principal.kind, principal.id],
      maxRows: 1,
    }));
    const row = rows[0];
    requireAuthorizedChannel(row?.channel_authorized, messageCapabilityError);
    if (!row?.source_channel_id || !row.source_mode || !row.object_key || !row.content_hash
        || row.encoded_bytes === null || !row.mime_type || !row.name || row.version === null) {
      throw new MessageAuthorityError(
        "message_attachment_not_found", 404, "Message attachment is not available",
      );
    }
    if (row.source_channel_id !== channelId) {
      const metadata = row.channel_metadata_json ?? {};
      if (metadata.kind !== "thread" || metadata.threadRootMessageId !== messageId ||
          metadata.threadRootChannelId !== row.source_channel_id) {
        throw new MessageAuthorityError(
          "message_attachment_not_found", 404, "Message attachment is not available",
        );
      }
    }
    const encodedBytes = Number(row.encoded_bytes);
    const version = Number(row.version);
    if (row.object_key !== `objects/${row.content_hash}` ||
        !/^[a-f0-9]{64}$/u.test(row.content_hash) || !Number.isSafeInteger(encodedBytes) ||
        encodedBytes < 1 || !Number.isSafeInteger(version) || version < 1) {
      throw new MessageAuthorityError(
        "postgres_fact_invalid", 500, "Message attachment authority is corrupt",
      );
    }
    return {
      channelId,
      messageId,
      visibilityScopeId: channelVisibilityScope({ mode: row.source_mode, channelId: row.source_channel_id, spaceId }),
      attachment: {
        id: attachmentId, name: row.name, mimeType: row.mime_type,
        size: encodedBytes, version, ...row.presentation_residual_json,
      },
      object: {
        objectKey: row.object_key, contentHash: row.content_hash,
        encodedBytes, checksum: row.content_hash,
      },
    };
  }

  async liveDeliveryRouting(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    messageId: string;
  }): Promise<MessageLiveRouting> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    const messageId = bounded(input.messageId, "messageId");
    return this.inSpace(requestId, "message.live-routing", spaceId, async (transaction) => {
      const messages = await transaction.query<QueryResultRow & {
        author_kind: string; author_id: string; metadata_json: Record<string, unknown> | null;
      }>({
        name: "message_live_routing_source_v1",
        text: `SELECT m.author_kind, m.author_id, c.metadata_json FROM data.messages m
          JOIN data.channels c ON c.space_id = m.space_id AND c.channel_id = m.channel_id
          WHERE m.space_id = $1 AND m.channel_id = $2 AND m.message_id = $3
            AND m.deleted_at IS NULL LIMIT 1`,
        values: [spaceId, channelId, messageId], maxRows: 1,
      });
      if (!messages[0]) throw new MessageAuthorityError("message_not_found", 404, "Message not found");
      const attention = await transaction.query<QueryResultRow & {
        subject_id: string; kind: string;
      }>({
        name: "message_live_routing_attention_v1",
        text: `SELECT subject_id, kind FROM data.message_attention WHERE space_id = $1
          AND channel_id = $2 AND message_id = $3 AND subject_id LIKE 'user:%'
          ORDER BY subject_id LIMIT 10000`,
        values: [spaceId, channelId, messageId], maxRows: 10_000,
      });
      return messageLiveRouting(
        transaction, spaceId, channelId, attention,
        messages[0].author_kind === "user" ? messages[0].author_id : undefined,
      );
    });
  }

  async liveRecipientUserIds(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
  }): Promise<string[]> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    return this.inSpace(requestId, "message.live-recipients", spaceId, (transaction) => liveRecipientUserIds(transaction, spaceId, channelId));
  }

  /**
   * The Channel's live readers and its Agents as their lists show them, from
   * one snapshot: what a change to an Instance's lifecycle pushes to those
   * readers, so none of them re-reads a list to learn it.
   */
  async liveAgentPresence(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    /** Instances whose lifecycle just changed: each is answered exactly, ended ones included. */
    instanceIds?: readonly string[];
  }): Promise<{ recipientUserIds: string[]; memberPresence: Record<string, ChannelMemberPresence>;
    instanceRecords: AgentInstanceRecord[] }> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    return this.inSpace(requestId, "message.live-agent-presence", spaceId, async (transaction) => {
      const recipientUserIds = await liveRecipientUserIds(transaction, spaceId, channelId);
      const instances = await readChannelInstances(transaction, spaceId, [channelId], input.instanceIds);
      return { recipientUserIds, memberPresence: instances.memberPresence.get(channelId) ?? {},
        instanceRecords: instances.records.get(channelId) ?? [] };
    });
  }

  /** The Channel's live audience as it stands now: who may read it, and whose cells hold its Instances. */
  async liveAudience(input: {
    requestId: string;
    spaceId: string;
    channelId: string;
  }): Promise<ChannelLiveAudience> {
    const { requestId, spaceId, channelId } = channelRequest(input);
    return this.inSpace(requestId, "message.live-audience", spaceId, async (transaction) => ({
      recipientUserIds: await liveRecipientUserIds(transaction, spaceId, channelId),
      instanceOwnerUserIds: await liveInstanceOwnerUserIds(transaction, channelId),
    }));
  }

  /**
   * The newest live messages, across every Channel of the Space the reader may
   * read, strictly older than a search rank. Search matches decoded bodies in
   * the Hub; this read only bounds and authorizes the candidates.
   */
  async searchCandidates(input: MessageSearchCandidatesInput): Promise<MessageSearchCandidate[]> {
    if (input.principal.kind !== "user" && input.principal.kind !== "agent") {
      throw new MessageAuthorityError("invalid_principal", 400, "principal is invalid");
    }
    const spaceId = bounded(input.spaceId, "spaceId");
    const principalId = bounded(input.principal.id, "principal.id");
    const limit = input.limit;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_SEARCH_CANDIDATE_PAGE) {
      throw new MessageAuthorityError("invalid_request", 400, "Search candidate limit is invalid");
    }
    const beforeRank = input.beforeRank === undefined ? null : bounded(input.beforeRank, "beforeRank");
    const channelId = input.channelId === undefined ? null : bounded(input.channelId, "channelId");
    const authorKind = input.authorKind ?? null;
    if (authorKind !== null && authorKind !== "user" && authorKind !== "agent") {
      throw new MessageAuthorityError("invalid_request", 400, "Search author is invalid");
    }
    const authorId = authorKind === "user" ? bounded(input.authorId, "authorId") : null;
    const placement = await this.placement(input.requestId, "message.search", spaceId);
    // A Channel filter reads a handful of Channels: their messages, sorted, are
    // few. Across a Space the reader may read most of its messages, so the read
    // walks the Space's rank index newest first and stops at the page. As a join
    // PostgreSQL would fetch and sort every readable message for one page, which
    // in a Space with a thousand readable Channels outlasted the read timeout.
    // Wrapped in IS TRUE the membership test is not turned into that join: it
    // stays a hashed probe of the readable Channels that the walk filters on.
    const readable = channelId === null
      ? "(m.channel_id IN (SELECT channel_id FROM readable)) IS TRUE"
      : "m.channel_id IN (SELECT channel_id FROM readable)";
    const rows = await this.database.transaction({
      requestId: input.requestId, operation: "message.search", statement: "single_read",
      placement: { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
    }, (transaction) => transaction.query<QueryResultRow>({
      name: channelId === null ? "message_search_candidates_v4" : "message_search_channel_candidates_v4",
      text: `WITH readable AS MATERIALIZED (
          SELECT c.channel_id FROM data.channels c
          WHERE c.space_id=$1 AND ($6::text IS NULL OR c.channel_id=$6 OR (c.metadata_json->>'kind'='thread' AND c.metadata_json->>'threadRootChannelId'=$6))
            AND ${channelCapabilityPredicate({ capability: "message_content_read",
            channelAlias: "c", principalKindSql: "$2::text", principalIdSql: "$3::text" })}
        )
        SELECT m.message_id,m.channel_id,m.timeline_sequence,m.entity_version,m.search_rank_sequence,
          m.author_kind,m.author_id,m.payload_bundle_base64,m.legacy_body,m.attachments_json,m.sent_at
        FROM data.messages m
        WHERE m.space_id=$1 AND ${readable}
          AND m.deleted_at IS NULL AND m.recalled_at IS NULL
          AND ($4::text IS NULL OR m.search_rank_sequence < $4)
          AND ($7::text IS NULL OR m.author_kind=$7) AND ($8::text IS NULL OR m.author_id=$8)
        ORDER BY m.search_rank_sequence DESC LIMIT $5`,
      values: [spaceId, input.principal.kind, principalId, beforeRank, limit, channelId, authorKind, authorId],
      maxRows: limit,
    }));
    return rows.map((row) => ({
      messageId: String(row.message_id),
      channelId: String(row.channel_id),
      timelineSequence: Number(row.timeline_sequence),
      entityVersion: Number(row.entity_version),
      searchRankSequence: String(row.search_rank_sequence),
      authorKind: String(row.author_kind),
      authorId: String(row.author_id),
      payloadBundleBase64: typeof row.payload_bundle_base64 === "string" ? row.payload_bundle_base64 : null,
      legacyBody: typeof row.legacy_body === "string" ? row.legacy_body : null,
      attachmentNames: attachmentNamesOf(row.attachments_json),
      sentAt: new Date(row.sent_at as string).toISOString(),
    }));
  }

  async history(input: MessageHistoryInput): Promise<MessageHistoryPage> {
    if (this.ownsRequestSession) return this.historyInSession(input);
    const session = this.database.openSession();
    try {
      return await new PostgresMessageRepository(session, true).historyInSession(input);
    } finally {
      await session.close();
    }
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
    const limit = Math.min(input.limit ?? 50, MAX_HISTORY_PAGE);
    const order = input.order ?? "sequence";
    if (order !== "sequence" && order !== "position") {
      throw new MessageAuthorityError("invalid_request", 400, "History order is invalid");
    }
    const selectedBounds = [
      input.before, input.beforeSequence, input.afterSequence,
      input.beforePosition, input.afterPosition,
    ].filter((value) => value !== undefined).length;
    if (!Number.isSafeInteger(limit) || limit < 1 || selectedBounds > 1) {
      throw new MessageAuthorityError("invalid_request", 400, "History bounds are invalid");
    }
    if (order === "position" && (input.before !== undefined || input.beforeSequence !== undefined || input.afterSequence !== undefined)) {
      throw new MessageAuthorityError("invalid_request", 400, "Position order requires position cursors");
    }
    if (order === "sequence" && (input.beforePosition !== undefined || input.afterPosition !== undefined ||
        input.beforeMessageId !== undefined || input.afterMessageId !== undefined)) {
      throw new MessageAuthorityError("invalid_request", 400, "Position cursors require order=position");
    }
    if ((input.beforeMessageId !== undefined && input.beforePosition === undefined) ||
        (input.afterMessageId !== undefined && input.afterPosition === undefined)) {
      throw new MessageAuthorityError("invalid_request", 400, "Position tie-breaker requires matching position cursor");
    }
    if (input.authorKind !== undefined && !["user", "agent", "app"].includes(input.authorKind)) {
      throw new MessageAuthorityError("invalid_request", 400, "History author is invalid");
    }
    const beforeTime = input.before === undefined ? null : new Date(input.before);
    if (beforeTime && !Number.isFinite(beforeTime.getTime())) {
      throw new MessageAuthorityError("invalid_request", 400, "History before timestamp is invalid");
    }
    const before = input.beforeSequence === undefined ? null : positive(input.beforeSequence, "beforeSequence");
    const after = input.afterSequence === undefined
      ? null
      : nonnegative(input.afterSequence, "afterSequence");
    const beforePosition = input.beforePosition === undefined ? null : input.beforePosition;
    const afterPosition = input.afterPosition === undefined ? null : input.afterPosition;
    if ((beforePosition !== null && !isValidMessagePosition(beforePosition)) ||
        (afterPosition !== null && !isValidMessagePosition(afterPosition))) {
      throw new MessageAuthorityError("invalid_request", 400, "History position cursor is invalid");
    }
    const beforeMessageId = input.beforeMessageId === undefined
      ? null : bounded(input.beforeMessageId, "beforeMessageId");
    const afterMessageId = input.afterMessageId === undefined
      ? null : bounded(input.afterMessageId, "afterMessageId");
    const placement = input.resolvedPlacement
      ? activeMessagePlacement(spaceId, input.resolvedPlacement)
      : await this.placement(requestId, "message.history", spaceId);
    const read = <T>(callback: (transaction: DatabaseTransaction) => Promise<T>) =>
      this.database.transaction({
        requestId, operation: "message.history", statement: "single_read",
        placement: { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
      }, callback);
    const forward = order === "position" ? afterPosition !== null : after !== null;
    const direction = forward ? "ASC" : "DESC";
    const selectColumns = `message_id, channel_id, timeline_sequence, position, parent_message_id,
      entity_version, author_kind, author_id, message_kind, content_hash, payload_kind, payload_ref,
      reactions_json, annotations_json, attachments_json, sent_at, edited_at, recalled_at, deleted_at,
      updated_at, search_rank_sequence, codec_id, payload_schema_version, field_presence_base64,
      payload_bundle_base64, body_hash, sender_snapshot_digest, record_digest, record_encoded_bytes`;
    const effectivePositionSql = `(COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C")`;
    const baseValues: unknown[] = [
      spaceId, channelId, principal.kind, principal.id, limit, limit + 1, `${principal.kind}:${principal.id}`,
    ];
    const buildHistoryQuery = (params: {
      historyPageSql: string;
      shownOrderSql: string;
      outerOrderSql: string;
    }) => `WITH history_input AS (
          SELECT $1::text AS space_id,$2::text AS channel_id,
            $3::text AS principal_kind,$4::text AS principal_id
        ), ${channelCapabilityCte({ capability: "message_content_read", inputCte: "history_input" })},
        history_page AS MATERIALIZED (
          ${params.historyPageSql}
        ), thread_candidates AS MATERIALIZED (
          SELECT DISTINCT ON (c.metadata_json->>'threadRootMessageId')
            c.metadata_json->>'threadRootMessageId' AS root_message_id,
            c.metadata_json->>'threadRootCopyMessageId' AS root_copy_message_id,
            c.channel_id AS thread_channel_id,
            GREATEST(c.updated_at,COALESCE(c.activity_at,c.updated_at)) AS thread_updated_at
          FROM data.channels c
          WHERE c.space_id=$1 AND c.metadata_json->>'threadRootChannelId'=$2
            AND c.metadata_json->>'kind'='thread'
            AND c.metadata_json->>'threadRootMessageId' IN (
              SELECT shown.message_id FROM history_page shown
              ORDER BY ${params.shownOrderSql} LIMIT $5)
            AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c",
              principalKindSql: "$3::text", principalIdSql: "$4::text" })}
          ORDER BY c.metadata_json->>'threadRootMessageId',
            c.updated_at DESC,c.channel_id
        ), thread_summaries AS MATERIALIZED (
          -- PostgreSQL 17 inlines an unmarked CTE and would repeat this reply
          -- count once per history row. The count itself stays the same.
          SELECT thread.root_message_id,thread.thread_channel_id,thread.thread_updated_at,
            (SELECT COUNT(*) FROM data.messages reply
              WHERE reply.space_id=$1 AND reply.channel_id=thread.thread_channel_id
                AND reply.deleted_at IS NULL
                AND reply.message_id<>COALESCE(thread.root_copy_message_id,'')
                AND reply.message_id<>thread.root_message_id) AS reply_count,
            COALESCE(preview.reply_rows,'[]'::jsonb) AS reply_rows
          FROM thread_candidates thread
          LEFT JOIN LATERAL (
            SELECT jsonb_agg(to_jsonb(reply_row) ORDER BY reply_row.timeline_sequence) AS reply_rows
            FROM (SELECT reply.* FROM data.messages reply
              WHERE reply.space_id=$1 AND reply.channel_id=thread.thread_channel_id
                AND reply.deleted_at IS NULL
                AND reply.message_id<>COALESCE(thread.root_copy_message_id,'')
                AND reply.message_id<>thread.root_message_id
              ORDER BY reply.timeline_sequence DESC LIMIT 2) reply_row
          ) preview ON TRUE
        ), history_metadata AS MATERIALIZED (
          SELECT COALESCE(granted.authorized, FALSE) AS history_authorized,
            CASE WHEN granted.authorized THEN COALESCE(cursor_row.acknowledged_sequence, 0) END
              AS acknowledged_sequence,
            CASE WHEN granted.authorized THEN cursor_row.updated_at END
              AS cursor_updated_at,
            CASE WHEN granted.authorized THEN cursor_row.fresh_ink_seen_at END
              AS fresh_ink_seen_at,
            CASE WHEN granted.authorized THEN cursor_row.fresh_ink_seen_blocks END
              AS fresh_ink_seen_blocks,
            CASE WHEN granted.authorized THEN COALESCE((SELECT content_revision
              FROM data.channel_content_counters
              WHERE space_id = $1 AND channel_id = $2 LIMIT 1), 0) END AS content_revision,
            CASE WHEN granted.authorized THEN COALESCE((SELECT MAX(timeline_sequence)
              FROM data.messages WHERE space_id = $1 AND channel_id = $2), 0) END
              AS history_head_sequence
          FROM (SELECT 1) one
          LEFT JOIN authorized_channel granted ON TRUE
          LEFT JOIN data.delivery_cursors cursor_row
            ON granted.authorized AND cursor_row.space_id=$1 AND cursor_row.channel_id=$2 AND cursor_row.subject_id=$7
        )
        SELECT meta.history_authorized,meta.acknowledged_sequence,
          meta.cursor_updated_at,meta.fresh_ink_seen_at,meta.fresh_ink_seen_blocks,
          meta.content_revision,meta.history_head_sequence,
          page.*,thread.thread_channel_id,thread.thread_updated_at,
          thread.reply_count,thread.reply_rows
        FROM history_metadata meta
        LEFT JOIN history_page page ON meta.history_authorized
        LEFT JOIN thread_summaries thread ON thread.root_message_id=page.message_id
        ORDER BY ${params.outerOrderSql}`;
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
      if (beforePosition !== null && beforeMessageId !== null) {
        const posParam = pushParam(beforePosition);
        const idParam = pushParam(beforeMessageId);
        extraPredicates.push(`AND (${effectivePositionSql}, message_id COLLATE "C") < (${posParam}::text COLLATE "C", ${idParam}::text COLLATE "C")`);
        queryName = `message_history_position_before_pair${authorSuffix}_v3`;
      } else if (beforePosition !== null) {
        const posParam = pushParam(beforePosition);
        extraPredicates.push(`AND ${effectivePositionSql} < (${posParam}::text COLLATE "C")`);
        queryName = `message_history_position_before_pos${authorSuffix}_v3`;
      } else if (afterPosition !== null && afterMessageId !== null) {
        const posParam = pushParam(afterPosition);
        const idParam = pushParam(afterMessageId);
        extraPredicates.push(`AND (${effectivePositionSql}, message_id COLLATE "C") > (${posParam}::text COLLATE "C", ${idParam}::text COLLATE "C")`);
        queryName = `message_history_position_after_pair${authorSuffix}_v3`;
      } else if (afterPosition !== null) {
        const posParam = pushParam(afterPosition);
        extraPredicates.push(`AND ${effectivePositionSql} > (${posParam}::text COLLATE "C")`);
        queryName = `message_history_position_after_pos${authorSuffix}_v3`;
      } else {
        queryName = `message_history_position_tail${authorSuffix}_v3`;
      }
      pageOrderSql = `${effectivePositionSql} ${direction}, (message_id COLLATE "C") ${direction}`;
      shownOrderSql = `(COALESCE(shown.position, lpad(shown.timeline_sequence::text, 19, '0')) COLLATE "C") ${direction}, (shown.message_id COLLATE "C") ${direction}`;
      outerOrderSql = `(COALESCE(page.position, lpad(page.timeline_sequence::text, 19, '0')) COLLATE "C") ${direction}, (page.message_id COLLATE "C") ${direction}`;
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
    if (input.authorKind !== undefined) {
      extraPredicates.push(`AND author_kind = ${pushParam(input.authorKind)}::text`);
    }
    const rows = await read((transaction) => transaction.query<HistoryPageRow>({
      name: queryName,
      text: buildHistoryQuery({
        historyPageSql: `SELECT ${selectColumns}
          FROM data.messages
          WHERE EXISTS (SELECT 1 FROM authorized_channel)
            AND space_id = $1 AND channel_id = $2 AND deleted_at IS NULL
            ${extraPredicates.join("\n            ")}
          ORDER BY ${pageOrderSql} LIMIT $6`,
        shownOrderSql,
        outerOrderSql,
      }),
      values: [...baseValues, ...extraValues],
      maxRows: limit + 1,
    }));
    const head = rows[0];
    requireAuthorizedChannel(head?.history_authorized, messageCapabilityError);
    const pageRows = rows.filter((row): row is HistoryPageRow & MessageRow => row.message_id !== null);
    const page = pageRows.slice(0, limit);
    if (!forward) page.reverse();
    const threadRows: ThreadSummaryRow[] = page.flatMap((row) => row.thread_channel_id === null ? [] : [{
      root_message_id: row.message_id,
      thread_channel_id: row.thread_channel_id,
      thread_updated_at: row.thread_updated_at ?? "",
      reply_count: row.reply_count ?? 0,
      reply_rows: row.reply_rows ?? [],
    }]);
    // Each follow-up queries only when the page needs it; otherwise it is no round trip.
    await read((transaction) => hydrateHistoryAttachmentVersions(transaction, spaceId, channelId, page));
    await read((transaction) => hydrateTombstoneSenders(transaction, spaceId,
      [...page, ...threadRows.flatMap((row) => row.reply_rows)]));
    const threadSummaries = new Map(threadRows.map((row) => [
      row.root_message_id, serializeThreadSummary(row),
    ]));
    const principalFreshInkReadState = serializeFreshInkCursorRow(head);
    return {
      messages: page.map((row) => {
        const message = serializeMessage(row);
        const threadSummary = threadSummaries.get(row.message_id);
        return threadSummary ? { ...message, threadSummary } : message;
      }),
      hasMore: pageRows.length > limit,
      principalAckedSequence: Number(head?.acknowledged_sequence ?? 0),
      ...(principalFreshInkReadState ? { principalFreshInkReadState } : {}),
      contentRevision: Number(head?.content_revision ?? 0),
      historyHeadSequence: Number(head?.history_head_sequence ?? 0),
    };
  }

  /**
   * One fenced read of every live non-system message in document order for
   * Channel Table of Contents projection. Authorization matches `history()`,
   * while skipping attachment/thread/tombstone hydration for low latency.
   */
  async outlineCandidates(input: MessageOutlineCandidatesInput): Promise<MessageOutlineCandidate[]> {
    if (this.ownsRequestSession) return this.outlineCandidatesInSession(input);
    const session = this.database.openSession();
    try {
      return await new PostgresMessageRepository(session, true).outlineCandidatesInSession(input);
    } finally {
      await session.close();
    }
  }

  private async outlineCandidatesInSession(input: MessageOutlineCandidatesInput): Promise<MessageOutlineCandidate[]> {
    const { requestId, spaceId, channelId, principal } = messageScope(input);
    const limit = Math.min(input.limit ?? MAX_OUTLINE_CANDIDATE_SCAN, MAX_OUTLINE_CANDIDATE_SCAN);
    if (!Number.isSafeInteger(limit) || limit < 1) {
      throw new MessageAuthorityError("invalid_request", 400, "Outline limit is invalid");
    }
    const placement = input.resolvedPlacement
      ? activeMessagePlacement(spaceId, input.resolvedPlacement)
      : await this.placement(requestId, "message.outline", spaceId);
    const effectivePositionSql = `(COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C")`;
    const rows = await this.database.transaction({
      requestId, operation: "message.outline", statement: "single_read",
      placement: { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
    }, (transaction) => transaction.query<QueryResultRow>({
      name: "message_outline_candidates_v1",
      text: `WITH outline_input AS (
          SELECT $1::text AS space_id, $2::text AS channel_id,
            $3::text AS principal_kind, $4::text AS principal_id
        ), ${channelCapabilityCte({ capability: "message_content_read", inputCte: "outline_input" })},
        outline_meta AS MATERIALIZED (
          SELECT COALESCE(granted.authorized, FALSE) AS outline_authorized
          FROM (SELECT 1) one LEFT JOIN authorized_channel granted ON TRUE
        ),
        outline_rows AS MATERIALIZED (
          SELECT message_id, timeline_sequence, position, author_kind, message_kind,
            payload_bundle_base64, legacy_body
          FROM data.messages
          WHERE EXISTS (SELECT 1 FROM authorized_channel)
            AND space_id = $1 AND channel_id = $2
            AND deleted_at IS NULL AND recalled_at IS NULL
            AND author_kind <> 'system'
          ORDER BY ${effectivePositionSql} ASC, (message_id COLLATE "C") ASC
          LIMIT $5
        )
        SELECT meta.outline_authorized,
          r.message_id, r.timeline_sequence, r.position, r.author_kind, r.message_kind,
          r.payload_bundle_base64, r.legacy_body
        FROM outline_meta meta
        LEFT JOIN outline_rows r ON meta.outline_authorized
        ORDER BY (COALESCE(r.position, lpad(r.timeline_sequence::text, 19, '0')) COLLATE "C") ASC,
          (r.message_id COLLATE "C") ASC`,
      values: [spaceId, channelId, principal.kind, principal.id, limit],
      maxRows: limit + 1,
    }));
    const head = rows[0];
    requireAuthorizedChannel(head?.outline_authorized, messageCapabilityError);
    const candidates: MessageOutlineCandidate[] = [];
    for (const row of rows) {
      if (row.message_id === null || row.message_id === undefined) continue;
      candidates.push({
        messageId: String(row.message_id),
        timelineSequence: Number(row.timeline_sequence),
        position: typeof row.position === "string" && row.position.length > 0 ? row.position : null,
        authorKind: String(row.author_kind),
        messageKind: String(row.message_kind),
        payloadBundleBase64: typeof row.payload_bundle_base64 === "string" ? row.payload_bundle_base64 : null,
        legacyBody: typeof row.legacy_body === "string" ? row.legacy_body : null,
      });
    }
    return candidates;
  }
}

/** Who answered a link, as the committed reply shows them. The relay into the
 *  link's Channel is written under the link owner's authority, so it carries
 *  the replier's name and face, never their identity. An Agent replier also
 *  names its exact Instance, so live delivery of the relay can skip it: an
 *  Instance answering its own link must not get its answer back as a turn. */
function replierPresentation(snapshot: Record<string, unknown>): {
  kind: "user" | "agent"; label: string; avatarUrl?: string; agentId?: string; instanceId?: string; registration?: AgentRegistrationKey;
} {
  const text = (value: unknown) => typeof value === "string" && value.trim() ? value : undefined;
  const agent = snapshot.kind === "agent";
  return {
    ...(agent && snapshot.registration ? { registration: parseAgentRegistrationKey(snapshot.registration) } : {}),
    kind: agent ? "agent" : "user",
    label: text(snapshot.label) ?? text(snapshot.name) ?? text(snapshot.agentName) ?? "Someone",
    ...(text(snapshot.avatarUrl) ? { avatarUrl: text(snapshot.avatarUrl) } : {}),
    ...(agent && text(snapshot.agentId) && text(snapshot.instanceId)
      ? { agentId: text(snapshot.agentId), instanceId: text(snapshot.instanceId) } : {}),
  };
}
