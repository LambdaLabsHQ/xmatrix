import { RETENTION_DOCUMENT_HEAD_CTE } from "./app-result-retention.js";
import { retryTransactionBeforeCommit } from "./transaction-recovery.js";
import { agentRunForbiddenReason, lockAgentRunChannels, requireAgentChannelAccess } from "./agent-channel-access.js";
import type { QueryResultRow } from "pg";
import { declaredWaitStandsSql } from "./message-attention-wait.js";
import { requireRunRegistrationAccess } from "./agent-registration-run.js";
import { ONBOARDING_MESSAGE_KIND, isDismissibleProblemMessageKind, type AgentRegistrationKey } from "@xmatrix/protocol";
import { ACTIVE_RUN_STATUS_SQL, parseAgentRegistrationKey, repoSummonReference, channelVisibilityScope, isHumanReadOnlyBlockKind, type ChannelFreshInkReadState } from "@xmatrix/protocol";
import type { ResolvedMessageWorkTarget } from "./message-work-target.js";

import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { commandFields } from "./command-fields.js";
import { readSpaceCommandReplay } from "./command-replay.js";
import { checkedStoredIso } from "./stored-values.js";
import { writeOutbox } from "./outbox.js";
import { channelCapabilityPredicate, requireChannelCapability, type ChannelCapability, type ChannelCapabilityGrant } from "./channel-capability-policy.js";
import { spaceBilling, type SpaceBillingPolicy } from "@xmatrix/billing";
import { MessageAuthorityError } from "./message-authority-error.js";
import { storedMessagePreview, type MessagePreview } from "./message-preview.js";
import { PostgresSpacePlacementDirectory, type SpacePlacement } from "./placement.js";
import { serializeMessageRow, type MessageRow as StoredMessageRow } from "./message-row.js";
import { recordBlockRevisionMutation } from "./block-revision-control.js";
import type { BlockActorRef } from "./block-store.js";
import { parseContentRevision } from "./message-move.js";
import { runMessageEditRowUpdate, runMessageRestoreRowUpdate, runMessageTombstoneRowUpdate } from "./message-document-patch.js";

export const messageCapabilityError = (failure: {
  code: "channel_not_found"; status: 404; message: string;
}) => new MessageAuthorityError(failure.code, failure.status, failure.message);

export function messageChannelCapability(transaction: DatabaseTransaction,
  input: { spaceId: string; channelId: string; principal: MessagePrincipal },
  capability: ChannelCapability): Promise<ChannelCapabilityGrant> {
  return requireChannelCapability(transaction, { ...input, capability, error: messageCapabilityError });
}

export const MAX_HISTORY_PAGE = 200;
export const MAX_SEARCH_CANDIDATE_PAGE = 1_000;
export const MAX_OUTLINE_CANDIDATE_SCAN = 2_000;
export const IDEMPOTENCY_TTL_MS = 30 * 24 * 60 * 60 * 1_000;

export type MessagePrincipal = { kind: "user" | "agent"; id: string;
  /** Server-internal proof for a collaborative write. Never part of a sender snapshot. */
  writeProof?: import("./agent-channel-access.js").AgentChannelRunProof;
};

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
  /** Canonical block fields from the encoded payload, independent of notification intent. */
  document?: { body: string; metadata?: Record<string, unknown> };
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
  prepared: Required<PreparedPostgresMessageRecord>;
  /** The deployment does not charge this Space Agent credits (docs/design/agent-credits.md). */
  creditsWaived?: boolean;
  /** Computed from raw HTTP content by the trusted Agent send boundary. */
  agentSendFingerprint?: string;
  /** Explicit final intent, bound to the authenticated sender's Run below. */
  finalReplyExecutionId?: string;
  finalReplyVoiceAction?: import("@xmatrix/protocol").VoiceAction;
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

export interface PreparedAppendContextRow extends QueryResultRow {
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

export interface AppendPreflightRow extends AppendPreflightTail {
  command_kind: string | null;
  request_digest: string | null;
  result_json: Record<string, unknown> | null;
  channel_id: string | null;
  channel_mode: string | null;
  channel_metadata_json: Record<string, unknown> | null;
  channel_authorized: boolean | null;
}

export interface AppendAgentProbeRow extends QueryResultRow {
  command_kind: string | null;
  request_digest: string | null;
  result_json: Record<string, unknown> | null;
  run_channel_id: string | null;
}

export interface AppendAgentAuthorizeRow extends AppendPreflightTail {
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

export interface AppendCommittedFactsRow extends QueryResultRow {
  search_rank: string;
  content_revision: string | number;
  channel_id: string;
}

export interface MessageRow extends StoredMessageRow {
  /** Set on history reads only: who a payload-less tombstone was from. */
  tombstone_sender?: Record<string, unknown>;
}

export interface ThreadSummaryRow extends QueryResultRow {
  root_message_id: string;
  thread_channel_id: string;
  thread_updated_at: Date | string;
  reply_count: string | number;
  reply_rows: MessageRow[];
}

export interface MutableMessageRow extends MessageRow {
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
      action?: "remove";
      expectedAnnotationVersion: number;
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

/** What still waits on a reader in a conversation after a read: the mentions they
 * have not answered and anything past their cursor, as a catalog read reports it.
 * Read at answer time, never stored with the command's replayable result. */
export async function remainingAttention(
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

export function iso(value: Date | string | null): string | null {
  return value === null ? null : checkedStoredIso(value,
    () => new MessageAuthorityError("postgres_fact_invalid", 500, "PostgreSQL timestamp is invalid"));
}

export function channelRequest(input: {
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

export interface MessageMoveCommandBase {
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

export function parsePlacementTargetIds(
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

export function messageScope(input: {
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
    principal: { kind: input.principal.kind, id: bounded(input.principal.id, "principal.id"),
      ...(input.principal.kind === "agent" && input.principal.writeProof ? { writeProof: input.principal.writeProof } : {}) },
  };
}

export function messageIdentity(input: Parameters<typeof messageScope>[0] & { messageId: string }) {
  return { ...messageScope(input), messageId: bounded(input.messageId, "messageId") };
}

export function requireMessageUpdate(rows: readonly QueryResultRow[]): void {
  if (!rows[0]) throw new MessageAuthorityError("message_version_conflict", 409, "Message version changed");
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

export function assertRecallUndoAuthor(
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

export async function requireBlockHomeWriteCapability(
  transaction: DatabaseTransaction,
  spaceId: string,
  channelId: string,
  candidate: { home_container_id?: string | null; channel_id: string },
  principal: MessagePrincipal,
): Promise<string> {
  const homeContainerId =
    typeof candidate.home_container_id === "string" && candidate.home_container_id.length > 0
      ? candidate.home_container_id
      : candidate.channel_id;
  if (homeContainerId !== channelId) {
    await requireChannelCapability(transaction, {
      spaceId,
      channelId: homeContainerId,
      principal,
      capability: "message_active_command",
      error: () =>
        new MessageAuthorityError("forbidden", 403, "Principal lacks write permission on block home container"),
    });
  }
  return homeContainerId;
}

export async function mutableMessage(
  transaction: DatabaseTransaction,
  input: { spaceId: string; channelId: string; messageId: string; principal: MessagePrincipal },
  lock: boolean,
  access: MessageMutationAccess,
  includeDeleted = false,
): Promise<MutableMessageRow> {
  // Admission at the HTTP boundary precedes content preparation and may be
  // stale by the time a writer acquires its locks. Fence the exact execution
  // before locking any target block, including every multi-block write.
  if (lock && input.principal.kind === "agent") {
    if (!input.principal.writeProof) throw new MessageAuthorityError("agent_run_proof_required", 403, "Agent write needs a current Run");
    await requireAgentChannelAccess(transaction, { spaceId: input.spaceId, channelId: input.channelId,
      agentId: input.principal.id, runProof: input.principal.writeProof, capability: "message_active_command" });
  }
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
  if (input.principal.kind === "user" && isHumanReadOnlyBlockKind(message.message_kind)) {
    throw new MessageAuthorityError("message_not_editable", 409, "This system guide is read-only");
  }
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
      (((input.principal.kind === "user" || input.principal.kind === "agent") && isCollaborativeProse) ||
        (input.principal.kind === "user" && isDismissibleProblemMessageKind(message.message_kind)))) {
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

export async function mutationReplay(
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

export async function applyMessageEditRowUpdate(
  transaction: DatabaseTransaction,
  input: Omit<Parameters<typeof runMessageEditRowUpdate>[1], "previewJson">,
): Promise<void> {
  const ok = await runMessageEditRowUpdate(transaction, {
    ...input,
    previewJson: storedMessagePreview(input.prepared.preview),
  });
  if (!ok) requireMessageUpdate([]);
}

export async function applyMessageTombstoneRowUpdate(
  transaction: DatabaseTransaction,
  input: Parameters<typeof runMessageTombstoneRowUpdate>[1],
): Promise<void> {
  if (!(await runMessageTombstoneRowUpdate(transaction, input))) requireMessageUpdate([]);
}

export async function applyMessageRestoreRowUpdate(
  transaction: DatabaseTransaction,
  input: Omit<Parameters<typeof runMessageRestoreRowUpdate>[1], "previewJson">,
): Promise<void> {
  const ok = await runMessageRestoreRowUpdate(transaction, {
    ...input,
    previewJson: storedMessagePreview(input.prepared.preview),
  });
  if (!ok) requireMessageUpdate([]);
}

export function optionalMutationLiveRouting(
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

export async function recordMessageMutationAndOutbox(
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

export async function finalizeMutation(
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
      ), doc_head AS (
        INSERT INTO data.channel_documents (space_id, channel_id, content_revision, updated_at)
        SELECT $1,$2,rev.content_revision,$9 FROM rev
        ON CONFLICT (space_id, channel_id) DO UPDATE SET
          content_revision = GREATEST(data.channel_documents.content_revision, EXCLUDED.content_revision),
          updated_at = GREATEST(data.channel_documents.updated_at, EXCLUDED.updated_at)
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
      ), redacted_blocks AS (
        UPDATE data.channel_document_blocks b SET
          body = '', metadata_json = '{}', attachments_json = '[]', media_refs_json = '[]',
          archived_at = $5, entity_version = d.entity_version, updated_at = GREATEST(b.updated_at, $5)
        FROM deleted d
        WHERE b.space_id = $1 AND b.channel_id = d.channel_id AND b.block_id = d.message_id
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
        RETURNING space_id, channel_id, content_revision, updated_at
      ), ${RETENTION_DOCUMENT_HEAD_CTE}, outbox_rows AS (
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

export async function liveRecipientUserIds(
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
export async function liveInstanceOwnerUserIds(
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
export async function messageLiveRouting(
  transaction: DatabaseTransaction,
  spaceId: string,
  channelId: string,
  attention: readonly { subject_id: string; kind: string }[],
  holderUserId?: string,
): Promise<MessageLiveRouting>;
export async function messageLiveRouting(
  transaction: DatabaseTransaction,
  spaceId: string,
  channelId: string,
  attention: readonly { subject_id: string; kind: string }[],
  holderUserId: string | undefined,
  options: { optionalOnEmptyRow: true },
): Promise<MessageLiveRouting | undefined>;
export async function messageLiveRouting(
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

export interface MessagePublishRow extends QueryResultRow {
  channel_id: string | null;
  accepted: boolean;
  result_json: Record<string, unknown> | null;
  sequence_confirmed: boolean;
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

export function serializeMessage(row: MessageRow): Record<string, unknown> {
  return {
    ...serializeMessageRow(row, iso),
    payloadRef: row.payload_kind === "redacted" ? "" : row.payload_ref,
    ...(row.tombstone_sender ? { tombstoneSender: row.tombstone_sender } : {}),
  };
}

export function serializeThreadSummary(row: ThreadSummaryRow): Record<string, unknown> {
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

export function attachmentNamesOf(value: unknown): string[] {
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
  /** Position-ordered window ending at the later of the two selected boundaries. */
  documentEndpoints?: readonly [string, string];
  messageId?: string;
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
  /** Optional fold-expansion scan cap evaluated inside the same single SQL query for `order=position`. */
  expandFoldedTo?: number;
  /** Only messages this kind of sender wrote: the last thing a person said, above a run of Agent replies. */
  authorKind?: "user" | "agent" | "app";
  /** The Space placement the caller resolved together with the Channel's
   *  route. It only selects the shard; the read still takes the fence. */
  resolvedPlacement?: SpacePlacement;
}

export interface MessageHistoryPage {
  messages: Record<string, unknown>[];
  hasMore: boolean;
  /** True when the single SQL read expanded foldable rows up to `expandFoldedTo`. */
  foldExpanded?: boolean;
  principalAckedSequence: number;
  principalFreshInkReadState?: ChannelFreshInkReadState;
  contentRevision: number;
  historyHeadSequence: number;
}

export type HistoryPageRow = QueryResultRow & {
  history_authorized: boolean | null;
  acknowledged_sequence: string | number | null;
  cursor_updated_at: Date | string | null;
  fresh_ink_seen_at: Date | string | null;
  fresh_ink_seen_blocks: unknown;
  content_revision: string | number | null;
  history_head_sequence: string | number | null;
  fold_expanded?: boolean | null;
  message_id: string | null;
  thread_channel_id: string | null;
  thread_updated_at: Date | string | null;
  reply_count: string | number | null;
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

export class PostgresMessageRepositoryCore {
  protected readonly placements: PostgresSpacePlacementDirectory;

  constructor(
    protected readonly database: AuthorityDatabase,
    protected readonly ownsRequestSession = false,
    protected readonly billing: SpaceBillingPolicy = spaceBilling,
  ) {
    this.placements = new PostgresSpacePlacementDirectory(database);
  }

  protected async placement(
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

  /** Runs `work` in one database-only transaction on the Space's placement, replaying once before COMMIT. */
  protected async inSpace<T>(requestId: string, operation: string, spaceId: string,
    work: (transaction: DatabaseTransaction) => Promise<T>,
    supplied?: PostgresMessagePlacement): Promise<T> {
    const { shardId, placementEpoch } = await this.placement(requestId, operation, spaceId, supplied);
    return retryTransactionBeforeCommit(
      this.database,
      { requestId, operation, placement: { spaceId, shardId, placementEpoch } },
      work,
    );
  }

  /** Alias retained for clarity at mutation call sites; shares pre-COMMIT replay on a fresh session. */
  protected retryInSpace<T>(requestId: string, operation: string, spaceId: string,
    work: (transaction: DatabaseTransaction) => Promise<T>,
    supplied?: PostgresMessagePlacement): Promise<T> {
    return this.inSpace(requestId, operation, spaceId, work, supplied);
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

}
