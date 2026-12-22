import { LiveDocumentEdits } from "./document-live-edits";
import { hydrateInlineChannelMediaAttachments } from "./inline-channel-media-attachments";
import type { ChunkMutationOp } from "./channel-document-adapter";
import { addedSummonTexts, canonicalEditWakeMentionScope, effectiveEditMentionScope } from "./runtime-transport/channel-message-frame";
import { reportPostgresConflict } from "./postgres-conflict-diagnostic";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import { recordMessageSearchFailure } from "./postgres-request-failure";
import {
  ContentControlError,
  DatabaseCommitUnknownError,
  DatabasePlacementStaleError,
  DEFAULT_BATCH_TAIL_PER_CHANNEL_MAX_BYTES,
  DEFAULT_BATCH_TAIL_TOTAL_MAX_BYTES,
  listTargetInlineCommentCandidates,
  MessageAuthorityError,
  normalizeDocumentRecoveryOpIds,
  PostgresBlockEvaluationTraceRepository,
  PostgresDocumentSettledOpsRepository,
  PostgresMessageRepository,
  PostgresSpaceControlRepository,
  readBatchChannelHistoryTails,
  readChannelDocumentWindows,
  readChannelEditedMessagesSince,
  SpaceControlError,
  updateInlineCommentAnchorMessage,
  XMATRIX_SYSTEM_AUTHOR_ID,
  type AppendPostgresMessage,
  type AuthorityDatabase,
  type AuthorityDatabaseSession,
  type BlockRevisionRecord,
  type DatabaseTransaction,
  type DingTalkEffectAuthority,
  type MessageEditFamily,
  type MessageOutlineCandidate,
  type MessagePrincipal,
  type MessageSearchCandidate,
  type PostgresDocumentPatchOperation,
  type PostgresMessageAgentRunIdentity,
  type PostgresMessagePlacement,
  type PostgresMessageSenderIdentity,
  type SpacePlacement,
  type UpsertBlockEvaluationTraceResult,
} from "@xmatrix/db";
import type { AppendMessageCommand, AuthorityPrincipal } from "./product-message-command";
import { blockSessionPgMergeMode, trimOuterChar } from "@xmatrix/core-mbt";
import {
  activityMessageKind,
  AGENT_INBOX_INSTRUCTIONS,
  AGENT_INSTRUCTION_MESSAGE_KINDS,
  agentAvatarUrlFromMetadata,
  agentModelLabel,
  attachmentKind,
  BLOCK_FOLD_METADATA_KEY,
  BROWSER_PAGE_METADATA_KEY,
  CHANNEL_ACTIVITY_MESSAGE_KIND,
  CHANNEL_ACTIVITY_PROVENANCE,
  CHANNEL_CONTROL_CONTRACT,
  CHANNEL_QUIET_MESSAGE_KIND,
  channelActivityLine,
  channelActivityOf,
  COLLABORATOR_INSTRUCTION_MESSAGE_KIND,
  COMMAND_RESULT_ANNOTATION_NAMESPACE,
  commandResultOf,
  commonAffixLengths,
  evaluateMessageAdmission,
  extractAgentInboxWakeSpec,
  HARNESS_QUESTIONNAIRE_KIND,
  harnessProgramId,
  hasValidAppMessagePresentation,
  isDismissibleProblemMessageKind,
  isDismissibleProblemNoticeMetadata,
  isNornAskProgramMessage,
  isOutlineEligibleChannelBody,
  isQuestionnaireAnswerMetadata,
  isRetiredPlanActivity,
  MAX_BATCH_FOLD_EXPANDED_HISTORY_LIMIT,
  MAX_FOLD_EXPANDED_HISTORY_LIMIT,
  mergePageConverging,
  mergePageWords,
  messagePublicationEvidence,
  normalizeAgentPresetRuntime,
  normalizeBlockFold,
  parseInlineCommentBlock,
  plainOutlineHeadingText,
  plainRecord,
  questionnaireStateOf,
  scanMarkdownHeadingLine,
  selectFoldAwareHistoryWindow,
  SettledCache,
  sha256Hex,
  tombstoneMutationGate,
  utf8ByteLength,
  voiceBlockOf,
  voiceHandoffOf,
  withInlineCommentAnchor,
  type AgentModelInfo,
  type BlockEvaluationTraceRecord,
  type ChannelActivity,
  type ChannelMessage,
  type ChannelOutlineEntry,
  type ChannelOutlineHeadingLevel,
  type ChannelOutlineResponse,
  type FoldableHistoryMessageLike,
  type MarkdownFenceTracker,
  type MessageSearchHit,
  type MessageSearchPage,
  type QuestionnaireState,
  type WorkActivityStep,
} from "@xmatrix/protocol";
import { documentPassageTransform } from "@xmatrix/protocol/page-document";
import { REDACTED_CONTENT_HASH } from "./product-message-command";
import { XMATRIX_SYSTEM_AVATAR_URL, XMATRIX_SYSTEM_LABEL } from "./xmatrix-system-identity";
import {
  decodeRelayV2MessagePayloadBundle,
  prepareRelayV2MessageRecord,
  RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
  relayV2MessageRichFieldsFromBundle,
} from "./relay-v2-message-record";
import { appConnectorMessageSenderSnapshot, getAppConnectorProvider } from "./app-connectors";
import { armAppResultRetention } from "./connectors/result-retention";
import { base64UrlDecodeBytes, base64UrlEncodeBytes, canonicalJson } from "./relay-v2-primitives";
import { productMessageSenderPresentation } from "./message-sender-presentation";
import { compactMessageBodyPreview } from "./message-body-preview";
import { canonicalizeAttachmentRefsByList } from "./channel-block-attachment-refs";
import { createPostgresAuthorityDatabase, forgetChannelRouteHint } from "./postgres-authority-fleet";
import { stablePostgresCacheKey } from "./postgres-cache-key";
import {
  postgresRetryAfterSeconds,
  postgresTransactionConflict,
  retryablePostgresFailure,
  TRANSACTION_CONFLICT,
} from "./postgres-error-classification";
import {
  logSlowMessageCoordination,
  recordMessageCoordination,
  type MessageCoordinationDurations,
} from "./postgres-coordination-observability";
import { POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS } from "./postgres-message-database-policy";
import { isBlockRevisionsEnabled } from "./block-revision-flag";
import type { Env } from "./types";
import { platformAdminSpaceId } from "./admin-platform-access";
import {
  shouldResolveDefaultWorkTarget,
  stripCallerWorkTargetMetadata,
  WORK_TARGET_INSTANCE_KEY,
  workTargetMetadataValue,
} from "./runtime-transport/channel-message-frame";
import { postgresPrincipalKind } from "./postgres-authority-http";

export type PostgresMessageDependencies = {
  database?: AuthorityDatabase;
  recoveryDatabase?: AuthorityDatabase;
  requestScoped?: boolean;
  isolateCacheKey?: string;
  placement?: PostgresMessagePlacement;
};

export interface PostgresRequestScope {
  database: AuthorityDatabaseSession;
  recoveryDatabase: AuthorityDatabase;
  requestScoped: true;
  isolateCacheKey?: string;
  close(): Promise<void>;
}

type PostgresMessageQueryInput = { channelId: string; principal: AuthorityPrincipal };
type PatchCandidateFamily = "edit-message" | "block-undo" | "recall-message";

const LAST_EDITED_BY_METADATA_KEY = "xmatrixLastEditedBy";
const COEDIT_ALLOWED_XMATRIX_KEYS = new Set<string>([
  WORK_TARGET_INSTANCE_KEY, BROWSER_PAGE_METADATA_KEY, LAST_EDITED_BY_METADATA_KEY,
]);
const COEDIT_FORBIDDEN_KEYS = new Set<string>([
  "crossChannelReply", "questionnaire", "humanActionCard", "nornRequest", "workActivity",
]);
const MAX_ISOLATE_CACHE_BUCKETS = 16;
const CHANNEL_SPACE_HINT_TTL_MS = 5 * 60_000;
const CHANNEL_SPACE_HINT_MAX_ENTRIES = 2_048;
const MAX_MUTATION_CONFLICT_ATTEMPTS = 5;
const BATCH_TAILS_PER_CHANNEL_BUDGET = DEFAULT_BATCH_TAIL_PER_CHANNEL_MAX_BYTES;
const BATCH_TAILS_TOTAL_BUDGET = DEFAULT_BATCH_TAIL_TOTAL_MAX_BYTES;
const SEARCH_RESULT_LIMIT = 80;
const SEARCH_CANDIDATE_PAGE = 1_000;
const SEARCH_FIRST_BUDGET = 5_000;
const SEARCH_RESUME_BUDGET = 20_000;
const SEARCH_SNIPPET_CHARS = 160;

export const XMATRIX_MESSAGE_SENDER_SNAPSHOT = {
  identityId: `system:${XMATRIX_SYSTEM_AUTHOR_ID}`, kind: "system", userId: "", email: "",
  label: XMATRIX_SYSTEM_LABEL, name: XMATRIX_SYSTEM_LABEL, avatarUrl: XMATRIX_SYSTEM_AVATAR_URL,
};

const nonEmpty = (v: unknown): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined);
const trimmedStr = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);

function isStreamingBlockMetadata(appMetadata: unknown): boolean {
  const meta = plainRecord(appMetadata);
  if (!meta) return false;
  if (meta.xmatrixLiveWork !== undefined || meta.xmatrixStreaming === true) return true;
  const activity = channelActivityOf(meta);
  return activity?.kind === "work" && activity.inProgress === true;
}

function isCollaborativelyEditableBlock(candidate: Record<string, unknown>, messageId: string, appMetadata: unknown): boolean {
  const senderKind = String(candidate.senderKind);
  if ((senderKind !== "user" && senderKind !== "agent") || String(candidate.messageKind) !== "xmatrix.message.text") return false;
  if (messageId.startsWith("thread-root:") || messageId.startsWith("app:") || isNornAskProgramMessage(messageId)) return false;
  const meta = plainRecord(appMetadata);
  if (meta) {
    for (const key of Object.keys(meta)) {
      if (COEDIT_FORBIDDEN_KEYS.has(key)) return false;
      if (/^xmatrix/iu.test(key) && !COEDIT_ALLOWED_XMATRIX_KEYS.has(key)) return false;
    }
  }
  return true;
}

export function postgresMessageBoundedText(value: unknown, field: string, maximumBytes = 300): string {
  const normalized = typeof value === "string" ? value.trim() : "";
  if (!normalized || utf8ByteLength(normalized) > maximumBytes) {
    throw new MessageAuthorityError("invalid_command", 400, `${field} is invalid`);
  }
  return normalized;
}

const bounded = postgresMessageBoundedText;

function record(value: unknown, field: string): Record<string, unknown> {
  const rec = plainRecord(value);
  if (!rec) throw new MessageAuthorityError("invalid_command", 400, `${field} is invalid`);
  return rec;
}

function assertMessageAdmission(body: string, isSystemFactNotice: boolean): void {
  const admission = evaluateMessageAdmission(body, { isSystemFactNotice });
  if (admission.rejectRetiredControl) {
    throw new MessageAuthorityError(
      CHANNEL_CONTROL_CONTRACT.singleMessageWriteBoundary.rejectionCode,
      400,
      admission.notice ?? "Imperative agent control commands are retired",
      false,
      admission.retiredControl,
    );
  }
}

function assertBlockRevisionsEnabled(env: Env, spaceId: string): void {
  if (!isBlockRevisionsEnabled(env, spaceId)) {
    throw new MessageAuthorityError("block_revisions_disabled", 403, "Block revision history is disabled for this Space");
  }
}

const digestPayload = (payload: unknown): Promise<string> => sha256Hex(canonicalJson(JSON.parse(JSON.stringify(payload))));

function principal(value: unknown): MessagePrincipal {
  const input = record(value, "principal");
  const kind = postgresPrincipalKind(input.kind, () => new MessageAuthorityError("invalid_principal", 400, "principal is invalid"));
  const proof = kind === "agent" && input.writeProof ? record(input.writeProof, "writeProof") : undefined;
  return {
    kind, id: bounded(input.id, "principal.id"),
    ...(proof ? {
      writeProof: {
        runId: bounded(proof.runId, "runId"),
        instanceId: bounded(proof.instanceId, "instanceId"),
        executionKey: bounded(proof.executionKey, "executionKey"),
      },
    } : {}),
  };
}

function importedSenderSnapshot(author: NonNullable<AppendMessageCommand["importedAuthor"]>, senderId: string): Record<string, unknown> {
  const name = bounded(author.name, "importedAuthor.name");
  return {
    identityId: `user:${senderId}`, kind: "user", userId: senderId, label: name, name,
    email: author.email ?? "", ...(author.avatarUrl ? { avatarUrl: author.avatarUrl } : {}),
  };
}

function agentSenderPresentation(value: unknown): Record<string, unknown> {
  const input = plainRecord(value);
  if (!input) return {};
  const picked = Object.fromEntries(
    ["goal", "gitBranch", "model", "effort", "statusChips"]
      .filter((key) => Object.prototype.hasOwnProperty.call(input, key))
      .map((key) => [key, input[key]]),
  );
  if (typeof picked.model === "string" && Array.isArray(input.models)) {
    const label = agentModelLabel(picked.model, input.models as readonly AgentModelInfo[]).slice(0, 128);
    const chips = Array.isArray(picked.statusChips) ? [...(picked.statusChips as Record<string, unknown>[])] : [];
    const index = chips.findIndex((chip) => typeof chip?.id === "string" && chip.id.toLowerCase() === "model");
    if (index >= 0) chips[index] = { ...chips[index], value: label };
    else chips.push({ id: "model", label: "Model", value: label });
    picked.statusChips = chips;
  }
  return picked;
}

function postgresSenderSnapshot(
  identity: PostgresMessageSenderIdentity,
  runIdentity?: PostgresMessageAgentRunIdentity,
): Record<string, unknown> {
  const identityId = identity.kind === "user" ? `user:${identity.id}` : identity.id;
  if (identity.kind === "user") {
    return {
      identityId, kind: "user", userId: identity.id, catalogVersion: identity.version,
      ...(identity.displayName ? { label: identity.displayName } : {}),
      ...(identity.email ? { email: identity.email } : {}),
      ...(identity.avatarUrl ? { avatarUrl: identity.avatarUrl } : {}),
    };
  }
  const avatarUrl = agentAvatarUrlFromMetadata(identity.metadata, normalizeAgentPresetRuntime(identity.runtime) ?? identity.runtime);
  const channelInstanceId = runIdentity ? String(runIdentity.channelInstanceId) : undefined;
  const instanceLabel = channelInstanceId ? `${identity.name}:${channelInstanceId}` : undefined;
  const presentation = agentSenderPresentation(runIdentity?.presentation);
  const statusChips = Array.isArray(presentation.statusChips) ? presentation.statusChips : [];
  return {
    ...presentation,
    ...(runIdentity?.repository ? {
      statusChips: [
        { id: "repo", label: "Repository", value: runIdentity.repository },
        ...statusChips.filter((chip) => typeof chip?.id === "string" && chip.id.toLowerCase() !== "repo"),
      ],
    } : {}),
    identityId, kind: "agent", agentId: identity.id, label: instanceLabel ?? identity.name,
    name: identity.name, agentName: identity.name, runtime: identity.runtime, userId: identity.ownerUserId,
    ...(runIdentity ? { registration: runIdentity.registration, instanceId: runIdentity.instanceId, channelInstanceId, instanceLabel } : {}),
    ...(runIdentity?.origin ? {
      originChannelId: runIdentity.origin.channelId,
      ...(runIdentity.origin.messageId ? { originMessageId: runIdentity.origin.messageId } : {}),
    } : {}),
    ...(identity.ownerEmail ? { email: identity.ownerEmail } : {}),
    ...(avatarUrl ? { avatarUrl } : {}),
    profileVersion: identity.version,
  };
}

function configuredShardId(env: Env): string {
  const shardId = env.RELAY_POSTGRES_SHARD_ID?.trim();
  if (!shardId) throw new Error("PostgreSQL message shard identity is unavailable");
  return shardId;
}

function database(env: Env): AuthorityDatabase {
  if (!env.RELAY_POSTGRES?.connectionString || !env.RELAY_POSTGRES_SHARD_ID?.trim()) {
    throw new Error("PostgreSQL message authority bindings are unavailable");
  }
  return createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-hub-message-authority", connectTimeoutMs: POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS,
    statementTimeoutMs: 5_000, transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000,
  });
}

export function openPostgresMessageRequestScope(env: Env, dependencies: { database?: AuthorityDatabase } = {}): PostgresRequestScope {
  const recoveryDatabase = dependencies.database ?? database(env);
  const requestDatabase = recoveryDatabase.openSession();
  const isolateCacheKey = !dependencies.database ? stablePostgresCacheKey(env.RELAY_POSTGRES, env.RELAY_POSTGRES_SHARD_ID) : undefined;
  return {
    database: requestDatabase, recoveryDatabase, requestScoped: true,
    ...(isolateCacheKey ? { isolateCacheKey } : {}),
    close: () => requestDatabase.close(),
  };
}

export async function withPostgresMessageRequestScope<T>(env: Env, operation: (scope: PostgresRequestScope) => Promise<T>): Promise<T> {
  const scope = openPostgresMessageRequestScope(env);
  try { return await operation(scope); } finally { await scope.close(); }
}

function postgresPreparedMessage(prepared: Awaited<ReturnType<typeof prepareRelayV2MessageRecord>>) {
  const bundle = decodeRelayV2MessagePayloadBundle(prepared.payloadBundleBytes);
  return {
    document: { body: bundle.body, metadata: relayV2MessageRichFieldsFromBundle(bundle).appMetadata },
    preview: { bodyPreview: compactMessageBodyPreview(bundle.body), senderSnapshot: bundle.senderSnapshot },
    codecId: prepared.codecId, payloadSchemaVersion: prepared.payloadSchemaVersion,
    fieldPresenceBase64: base64UrlEncodeBytes(prepared.fieldPresenceBytes),
    payloadBundleBase64: base64UrlEncodeBytes(prepared.payloadBundleBytes),
    bodyHash: prepared.bodyHash, senderSnapshotDigest: prepared.senderSnapshotDigest,
    recordDigest: prepared.recordDigest, recordEncodedBytes: prepared.recordEncodedBytes,
  };
}

function productMessageFromStored(
  candidate: Record<string, unknown>,
  stored: ReturnType<typeof postgresPreparedMessage>,
  overrides: Record<string, unknown> & { entityVersion: unknown },
): Record<string, unknown> {
  const { entityVersion, ...rowOverrides } = overrides;
  return {
    ...postgresProductMessage({
      ...candidate, payloadBundleBase64: stored.payloadBundleBase64, bodyHash: stored.bodyHash,
      senderSnapshotDigest: stored.senderSnapshotDigest, recordDigest: stored.recordDigest, ...rowOverrides,
    }),
    entityVersion,
  };
}

async function messageContext(
  env: Env, channelIdValue: string, requestId: string,
  dependencies: PostgresMessageDependencies = {}, knownSpaceId?: string,
) {
  const authorityDatabase = dependencies.database ?? database(env);
  const channelId = bounded(channelIdValue, "channelId");
  const spaceId = knownSpaceId
    ? bounded(knownSpaceId, "spaceId")
    : await new PostgresSpaceControlRepository(authorityDatabase, configuredShardId(env)).resolveChannelSpaceId({ requestId, channelId });
  return {
    authorityDatabase, channelId, spaceId, requestId,
    messages: new PostgresMessageRepository(authorityDatabase, dependencies.requestScoped === true),
  };
}

async function commandContext(
  env: Env, channelId: string, input: Record<string, unknown>, operation: string,
  dependencies: PostgresMessageDependencies = {}, knownSpaceId?: string,
) {
  const commandId = bounded(input.commandId, "commandId");
  const actor = principal(input.principal);
  const requestId = `${operation}:${commandId}`.slice(0, 200);
  return { commandId, actor, ...await messageContext(env, channelId, requestId, dependencies, knownSpaceId) };
}

async function queryContext(
  env: Env, input: PostgresMessageQueryInput, operation: string, dependencies: PostgresMessageDependencies = {},
) {
  const actor = principal(input.principal);
  return { actor, ...await messageContext(env, input.channelId, `${operation}:${crypto.randomUUID()}`, dependencies) };
}

export function postgresMessageFailure(error: unknown): {
  status: number;
  body: { error: string; code: string; retryable: boolean };
  outage: boolean;
  reported: boolean;
  diagnosticId?: string;
  reason?: string;
} {
  if (error instanceof MessageAuthorityError || error instanceof ContentControlError
    || (error instanceof SpaceControlError && (error.status < 500 || error.retryable))) {
    return {
      status: error.status,
      body: {
        error: error.message, code: error.code, retryable: error.retryable,
        ...(error instanceof MessageAuthorityError && error.details !== undefined ? { details: error.details } : {}),
      },
      outage: error.retryable && error.status === 503,
      reported: false,
      ...(error instanceof MessageAuthorityError && error.reason ? { reason: error.reason } : {}),
    };
  }
  if (postgresTransactionConflict(error)) {
    reportPostgresConflict(error);
    return { status: 503, outage: true, reported: true, body: { ...TRANSACTION_CONFLICT, retryable: true } };
  }
  const { diagnosticId } = captureServerErrorDiagnostic("postgres.message-authority", error);
  const outage = retryablePostgresFailure(error);
  const body = outage
    ? { error: "PostgreSQL message authority is unavailable", code: "postgres_message_authority_unavailable", retryable: true }
    : { error: "PostgreSQL message request failed", code: "postgres_message_authority_internal_error", retryable: false };
  return { status: outage ? 503 : 500, outage, reported: true, diagnosticId, body };
}

export function postgresMessageErrorResponse(error: unknown): Response {
  const failure = postgresMessageFailure(error);
  return Response.json(failure.body, {
    status: failure.status,
    headers: {
      "cache-control": "private, no-store",
      ...(failure.outage ? { "retry-after": String(postgresRetryAfterSeconds(error)) } : {}),
    },
  });
}

export async function postgresMessageAppend(
  env: Env,
  channelIdValue: string,
  commandValue: Record<string, unknown>,
  dependencies: PostgresMessageDependencies & {
    spaceId?: string; agentSendFingerprint?: string; dingtalkEffect?: DingTalkEffectAuthority; importedHistory?: boolean;
  } = {},
): Promise<Record<string, unknown>> {
  const channelId = bounded(channelIdValue, "channelId");
  const command = commandValue as unknown as AppendMessageCommand & { sealedAttachments?: Record<string, unknown>[] };
  const commandId = bounded(command.commandId, "commandId");
  const messageId = bounded(command.messageId, "messageId");
  const actor = principal(command.principal);
  if (isQuestionnaireAnswerMetadata(command.residual?.appMetadata)) {
    throw new MessageAuthorityError("invalid_command", 400, "Answer the questionnaire on its card");
  }
  if (AGENT_INSTRUCTION_MESSAGE_KINDS.some((kind) => kind === command.messageKind)
    || command.messageKind === COLLABORATOR_INSTRUCTION_MESSAGE_KIND
    || messageId.startsWith(AGENT_INBOX_INSTRUCTIONS.idPrefix) || isNornAskProgramMessage(messageId)
    || extractAgentInboxWakeSpec({ metadata: plainRecord(command.residual?.appMetadata) })) {
    throw new MessageAuthorityError("invalid_command", 400, "Runtime instructions belong in the Agent Inbox");
  }
  const appAuthorId = command.appAuthorId === undefined ? undefined : bounded(command.appAuthorId, "appAuthorId");
  const xmatrixAuthor = command.xmatrixAuthor === true;
  const imported = command.importedAuthor;
  const specialAuthorCount = Number(Boolean(appAuthorId)) + Number(xmatrixAuthor) + Number(Boolean(imported));
  const invalidSpecialAuthor = specialAuthorCount > 1
    || (specialAuthorCount === 1 && (Boolean(command.agentRunProof) || command.senderId !== undefined || Boolean(command.threadRootCopyAuthorKind)));
  if (invalidSpecialAuthor
    || (appAuthorId && !getAppConnectorProvider(appAuthorId))
    || ((xmatrixAuthor || imported) && actor.kind !== "user")) {
    const label = appAuthorId ? "App" : xmatrixAuthor ? "xMatrix" : "Imported";
    throw new MessageAuthorityError("invalid_command", 400, `${label} message author is invalid`);
  }
  if (appAuthorId && !hasValidAppMessagePresentation(command.residual?.appMetadata)) {
    throw new MessageAuthorityError(
      "invalid_app_message_presentation", 400,
      "App-authored messages must declare a structured presentation (xmatrixEventCard, fact block, private receipt, or system_fact)",
    );
  }
  const presentedAuthor = appAuthorId ? { kind: "app" as const, id: appAuthorId }
    : xmatrixAuthor ? { kind: "system" as const, id: XMATRIX_SYSTEM_AUTHOR_ID }
    : imported ? { kind: "user" as const, id: bounded(`${imported.source}:${imported.id}`, "importedAuthor.id") }
    : undefined;
  const senderKind: AppendPostgresMessage["senderKind"] = presentedAuthor?.kind ?? command.threadRootCopyAuthorKind ?? actor.kind;
  const senderId = presentedAuthor?.id ?? bounded(command.senderId ?? actor.id, "senderId");
  const messageKind = bounded(activityMessageKind(command.messageKind, command.residual?.appMetadata) ?? "xmatrix.message.text", "messageKind");
  const sentAt = command.sentAt ? new Date(command.sentAt).toISOString() : new Date().toISOString();
  if (!Number.isFinite(Date.parse(sentAt)) || typeof command.body !== "string") {
    throw new MessageAuthorityError("invalid_command", 400, "message payload is invalid");
  }
  const rawAppMetadata = plainRecord(plainRecord(command.residual)?.appMetadata);
  assertMessageAdmission(
    command.body,
    Boolean(presentedAuthor) || dependencies.importedHistory === true || messageKind !== "xmatrix.message.text" || rawAppMetadata?.xmatrixSystemNotice === true,
  );

  const startedAt = performance.now();
  const durations: MessageCoordinationDurations = { routeMs: 0, prepareMs: 0, reserveMs: 0, encodeMs: 0, appendMs: 0, confirmMs: 0, totalMs: 0 };
  let observedSpaceId: string | undefined;
  const reportCoordination = (outcome: "ok" | "error", errorCode?: string) => {
    durations.totalMs = performance.now() - startedAt;
    recordMessageCoordination({ env, outcome, ...(errorCode ? { errorCode } : {}), durations });
    logSlowMessageCoordination({ outcome, commandId, spaceId: observedSpaceId, channelId, ...(errorCode ? { errorCode } : {}), durations });
  };
  try {
    const runProof = command.agentRunProof
      ? { runId: command.agentRunProof.runId, executionKey: command.agentRunProof.executionKey, instanceId: command.agentRunProof.instanceId }
      : undefined;
    let phaseAt = performance.now();
    const { authorityDatabase, spaceId, messages } = await messageContext(
      env, channelId, `message-space:${commandId}`.slice(0, 200), dependencies, dependencies.spaceId,
    );
    observedSpaceId = spaceId;
    durations.routeMs = performance.now() - phaseAt;

    const rawResidual = command.residual;
    const sanitizedAppMetadata = stripCallerWorkTargetMetadata(rawAppMetadata);
    const replyToMessageId = typeof rawResidual?.replyToMessageId === "string" ? rawResidual.replyToMessageId : undefined;
    const resolveWorkTarget = !presentedAuthor && !command.threadRootCopyAuthorKind && shouldResolveDefaultWorkTarget({
      body: command.body, messageId, messageKind, senderKind, metadata: sanitizedAppMetadata,
    });
    phaseAt = performance.now();
    const preparedContext = await messages.prepareAppend({
      requestId: `message-prepare:${commandId}`.slice(0, 200), spaceId, channelId, principal: actor,
      ...(presentedAuthor ? {} : { senderPrincipal: { kind: senderKind as "user" | "agent", id: senderId } }),
      runProof,
      ...(resolveWorkTarget ? {
        workTarget: {
          body: command.body, senderKind: senderKind as "user" | "agent",
          ...(runProof?.instanceId ? { senderInstanceId: runProof.instanceId } : senderKind === "agent" ? { senderInstanceId: senderId } : {}),
          ...(replyToMessageId ? { replyToMessageId } : {}),
        },
      } : {}),
      ...(dependencies.placement ? { placement: dependencies.placement } : {}),
    });
    const resolvedWorkTarget = preparedContext.workTarget && preparedContext.workTarget.mode !== "bypass" ? preparedContext.workTarget : undefined;
    const effectiveAppMetadata = resolvedWorkTarget
      ? { ...sanitizedAppMetadata, [WORK_TARGET_INSTANCE_KEY]: workTargetMetadataValue(resolvedWorkTarget) }
      : sanitizedAppMetadata;
    const transcript = effectiveAppMetadata?.xmatrixProvenance === "system_fact" && voiceBlockOf(effectiveAppMetadata);
    const silent = imported || transcript || messageKind === CHANNEL_ACTIVITY_MESSAGE_KIND
      || (messageKind === CHANNEL_QUIET_MESSAGE_KIND && !voiceHandoffOf(effectiveAppMetadata));
    const persistedAfterMessageId = trimmedStr(command.afterMessageId);
    const effectiveResidual = rawResidual === undefined && !resolvedWorkTarget && !persistedAfterMessageId ? undefined : (() => {
      const base = rawResidual ? { ...rawResidual } : {};
      if (persistedAfterMessageId && !trimmedStr(base.afterMessageId)) base.afterMessageId = persistedAfterMessageId;
      if (effectiveAppMetadata && Object.keys(effectiveAppMetadata).length > 0) base.appMetadata = effectiveAppMetadata;
      else delete base.appMetadata;
      return Object.keys(base).length > 0 ? base : undefined;
    })();
    durations.prepareMs = performance.now() - phaseAt;

    phaseAt = performance.now();
    const canonicalSender = presentedAuthor ? undefined : postgresSenderSnapshot(preparedContext.senderIdentity!, preparedContext.agentRunIdentity);
    const senderSnapshot = appAuthorId ? appConnectorMessageSenderSnapshot(appAuthorId)
      : xmatrixAuthor ? XMATRIX_MESSAGE_SENDER_SNAPSHOT
      : imported ? importedSenderSnapshot(imported, senderId)
      : runProof ? { ...agentSenderPresentation(command.senderSnapshot), ...canonicalSender }
      : command.senderSnapshot === undefined ? canonicalSender!
      : (({ originChannelId: _c, originMessageId: _m, ...rest }) => rest)(record(command.senderSnapshot, "senderSnapshot"));
    const reservation = await messages.reserveAppendSequence({
      requestId: `message-reserve:${commandId}`.slice(0, 200), spaceId, channelId, commandId,
      observedPostgresHead: preparedContext.sequence, ...(dependencies.placement ? { placement: dependencies.placement } : {}),
    });
    durations.reserveMs = performance.now() - phaseAt;

    phaseAt = performance.now();
    const prepared = await prepareRelayV2MessageRecord({
      messageId, channelId, timelineSequence: reservation.sequence, senderKind, senderId, messageKind,
      payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION, entityVersion: 1, sentAt, body: command.body, senderSnapshot,
      ...(effectiveResidual !== undefined ? { residual: effectiveResidual } : {}),
    });
    const { sealedAttachments: _sa, resolvedAttentionTargets: _rat, readThroughSequence: _rts, ...digestBody } = command;
    const requestDigest = await digestPayload(command.agentRunProof ? { ...digestBody, senderSnapshot: undefined } : digestBody);
    durations.encodeMs = performance.now() - phaseAt;

    const appendInput = {
      requestId: `message-append:${commandId}`.slice(0, 200), commandId, spaceId, channelId, messageId,
      sequence: reservation.sequence, principal: actor, senderKind, senderId, messageKind, sentAt, requestDigest,
      prepared: postgresPreparedMessage(prepared), agentSendFingerprint: dependencies.agentSendFingerprint,
      finalReplyExecutionId: command.finalReplyExecutionId, finalReplyVoiceAction: command.finalReplyVoiceAction,
      senderSnapshot, attentionBody: silent ? "" : command.body, certifyMessageAsk: !silent,
      ...(command.awaitsResponse === true ? { awaitsResponse: true } : {}),
      ...(command.launch === true ? { launch: true } : {}),
      ...(command.waitsOnUserIds?.length ? { waitsOnUserIds: command.waitsOnUserIds } : {}),
      invocationSelections: command.invocationSelections, runProof, attachments: command.sealedAttachments,
      attachmentOwnerUserId: command.sealedAttachments?.length
        ? bounded(command.authorityRootUserId ?? (typeof senderSnapshot.userId === "string" ? senderSnapshot.userId : ""), "attachmentOwnerUserId")
        : undefined,
      replyToMessageId,
      ...(typeof command.afterMessageId === "string" ? { afterMessageId: command.afterMessageId } : {}),
      ...(typeof command.underMessageId === "string" ? { underMessageId: command.underMessageId } : {}),
      creditsWaived: spaceId === platformAdminSpaceId(env),
      ...(dependencies.placement ? { placement: dependencies.placement } : {}),
    };
    let result: Record<string, unknown>;
    phaseAt = performance.now();
    try {
      result = await messages.append(appendInput, dependencies.dingtalkEffect);
    } catch (error) {
      if (!(error instanceof DatabaseCommitUnknownError)) throw error;
      const recovery = new PostgresMessageRepository(dependencies.recoveryDatabase ?? authorityDatabase);
      result = await recovery.reconcileAppend(
        { requestId: `message-reconcile:${commandId}`.slice(0, 200), commandId, requestDigest, spaceId },
        dependencies.dingtalkEffect ? { authority: dependencies.dingtalkEffect, bodyHash: appendInput.prepared.bodyHash } : undefined,
      ) ?? await recovery.append({ ...appendInput, requestId: `message-retry:${commandId}`.slice(0, 200) }, dependencies.dingtalkEffect);
    }
    durations.appendMs = performance.now() - phaseAt;
    if (result.billingNotice && typeof result.billingNotice === "object") {
      const noticeUserId = actor.kind === "user" ? actor.id : preparedContext.agentRunIdentity?.registration.ownerUserId;
      result = { ...result, billingNotice: noticeUserId ? { ...result.billingNotice as Record<string, unknown>, userId: noticeUserId } : undefined };
    }
    reportCoordination("ok");

    const appendResult = resolvedWorkTarget ? { ...result, workTarget: resolvedWorkTarget } : result;
    const appendMsg: Record<string, unknown> = {
      messageId: appendResult.messageId ?? messageId, channelId, body: command.body,
      attachments: Array.isArray(appendResult.attachments) ? appendResult.attachments : [],
    };
    await hydrateInlineChannelMediaAttachments(messages, {
      requestId: appendInput.requestId, spaceId, channelId,
      ...(dependencies.placement ? { placement: dependencies.placement } : {}), messages: [appendMsg],
    });
    return Array.isArray(appendMsg.attachments) && appendMsg.attachments.length > 0
      ? { ...appendResult, attachments: appendMsg.attachments } : appendResult;
  } catch (error) {
    reportCoordination("error", error instanceof MessageAuthorityError ? error.code : error instanceof Error ? error.name : "unknown");
    throw error;
  }
}

type CachedChannelSpacePlacement = { spaceId: string; placement: SpacePlacement };
const channelRouteHintsByDirectory = new Map<string, SettledCache<string, PostgresMessagePlacement>>();
const channelSpaceHintsByDatabase = new WeakMap<object, SettledCache<string, CachedChannelSpacePlacement>>();
const channelSpaceHintsByDirectory = new Map<string, SettledCache<string, CachedChannelSpacePlacement>>();

function getIsolateCacheBucket<V>(map: Map<string, SettledCache<string, V>>, key: string): SettledCache<string, V> {
  let cache = map.get(key);
  if (!cache) {
    if (map.size >= MAX_ISOLATE_CACHE_BUCKETS) map.clear();
    map.set(key, (cache = new SettledCache(CHANNEL_SPACE_HINT_MAX_ENTRIES)));
  }
  return cache;
}

function directoryChannelRouteHints(env: Env): SettledCache<string, PostgresMessagePlacement> | null {
  const key = stablePostgresCacheKey(env.RELAY_POSTGRES, env.RELAY_POSTGRES_SHARD_ID);
  return key ? getIsolateCacheBucket(channelRouteHintsByDirectory, key) : null;
}

function channelSpaceHints(env: Env, dependencies: PostgresMessageDependencies, db: object): SettledCache<string, CachedChannelSpacePlacement> {
  const connectionKey = dependencies.isolateCacheKey
    ?? (!dependencies.database ? stablePostgresCacheKey(env.RELAY_POSTGRES, env.RELAY_POSTGRES_SHARD_ID) : undefined);
  if (connectionKey) return getIsolateCacheBucket(channelSpaceHintsByDirectory, connectionKey);
  let cache = channelSpaceHintsByDatabase.get(db);
  if (!cache) channelSpaceHintsByDatabase.set(db, (cache = new SettledCache(CHANNEL_SPACE_HINT_MAX_ENTRIES)));
  return cache;
}

export async function postgresMessageRoute(
  env: Env, channelId: string, requestId: string, dependencies: { database?: AuthorityDatabase; fresh?: boolean } = {},
): Promise<PostgresMessagePlacement> {
  const route = await new PostgresSpaceControlRepository(dependencies.database ?? database(env), configuredShardId(env))
    .resolveChannelSpaceRoute({ requestId, channelId, ...(dependencies.fresh ? { fresh: true } : {}) });
  const placement: PostgresMessagePlacement = { spaceId: route.spaceId, shardId: route.shardId, placementEpoch: route.placementEpoch };
  if (!dependencies.database) directoryChannelRouteHints(env)?.set(channelId, placement, Date.now() + CHANNEL_SPACE_HINT_TTL_MS);
  return placement;
}

export async function postgresCachedMessageRoute(
  env: Env, channelId: string, requestId: string, dependencies: { database?: AuthorityDatabase } = {},
): Promise<{ placement: PostgresMessagePlacement; fromCache: boolean }> {
  const cached = !dependencies.database ? directoryChannelRouteHints(env)?.get(channelId) : undefined;
  return cached ? { placement: cached, fromCache: true } : { placement: await postgresMessageRoute(env, channelId, requestId, dependencies), fromCache: false };
}

export function staleChannelRoute(error: unknown): boolean {
  if (error instanceof DatabasePlacementStaleError) return true;
  const failure = error as { status?: unknown; code?: unknown } | null;
  return failure?.status === 404 || failure?.code === "space_placement_unavailable";
}

export function evictCachedMessageRoute(env: Env, channelId: string, authorityDatabase?: AuthorityDatabase): void {
  directoryChannelRouteHints(env)?.delete(channelId);
  authorityDatabase?.placementHints?.forgetChannelRoute(channelId);
  forgetChannelRouteHint(env, channelId);
}

export async function postgresMessageReceipt(
  env: Env,
  input: PostgresMessageQueryInput & { messageId: string; expectedBodyHash?: string; runProof?: AppendPostgresMessage["runProof"] },
  dependencies: PostgresMessageDependencies = {},
) {
  const ctx = await queryContext(env, input, "http-append-receipt", dependencies);
  return ctx.messages.httpAppendReceipt({
    requestId: ctx.requestId, spaceId: ctx.spaceId, channelId: ctx.channelId, principal: ctx.actor,
    messageId: input.messageId, runProof: input.runProof, expectedBodyHash: input.expectedBodyHash,
  });
}

export async function postgresMessageExists(
  env: Env, input: PostgresMessageQueryInput & { messageId: string }, dependencies: PostgresMessageDependencies = {},
): Promise<boolean> {
  const ctx = await queryContext(env, input, "message-exists", dependencies);
  return ctx.messages.exists({
    requestId: ctx.requestId, spaceId: ctx.spaceId, channelId: ctx.channelId, messageId: input.messageId, principal: ctx.actor,
  });
}

async function runChannelReadWithCachedRoute<T>(
  env: Env,
  input: { channelId: string; principal: AuthorityPrincipal },
  operationPrefix: string,
  dependencies: PostgresMessageDependencies,
  run: (ctx: {
    authorityDatabase: AuthorityDatabase; repository: PostgresMessageRepository; requestId: string;
    channelId: string; actor: MessagePrincipal; route: CachedChannelSpacePlacement;
  }) => Promise<T>,
): Promise<{ channelId: string; value: T }> {
  const actor = principal(input.principal);
  const requestId = `${operationPrefix}:${crypto.randomUUID()}`;
  const channelId = bounded(input.channelId, "channelId");
  const authorityDatabase = dependencies.database ?? database(env);
  const repository = new PostgresMessageRepository(authorityDatabase, dependencies.requestScoped === true);
  const hints = channelSpaceHints(env, dependencies, authorityDatabase);
  const resolveRoute = async (fresh = false): Promise<CachedChannelSpacePlacement> => {
    const resolved = await new PostgresSpaceControlRepository(authorityDatabase, configuredShardId(env))
      .resolveChannelSpacePlacement({ requestId, channelId, ...(fresh ? { fresh: true } : {}) });
    hints.set(channelId, { spaceId: resolved.spaceId, placement: resolved.placement }, Date.now() + CHANNEL_SPACE_HINT_TTL_MS);
    return resolved;
  };
  const execute = (route: CachedChannelSpacePlacement) => run({ authorityDatabase, repository, requestId, channelId, actor, route });
  const freshHint = hints.get(channelId);
  if (!freshHint) return { channelId, value: await execute(await resolveRoute()) };
  try {
    return { channelId, value: await execute(freshHint) };
  } catch (error) {
    if (!staleChannelRoute(error)) throw error;
    hints.delete(channelId);
    authorityDatabase.placementHints?.forgetChannelRoute(channelId);
    return { channelId, value: await execute(await resolveRoute(true)) };
  }
}

function selectFoldWindow(rows: Record<string, unknown>[], requestedLimit: number, expandCap: number, absorbSmallHeadToStart: boolean) {
  return selectFoldAwareHistoryWindow(rows as readonly FoldableHistoryMessageLike[], {
    targetVisibleBlocks: requestedLimit, minRawRows: requestedLimit, maxRawRows: expandCap, absorbSmallHeadToStart,
  });
}

type PostgresMessageHistoryInput = {
  documentEndpoints?: readonly [string, string]; messageId?: string; channelId: string; before?: string;
  beforeSequence?: number; afterSequence?: number; order?: "sequence" | "position";
  beforePosition?: string; beforeMessageId?: string; afterPosition?: string; afterMessageId?: string;
  limit?: number; expandFoldedTo?: number; senderKind?: "user" | "agent" | "app"; principal: AuthorityPrincipal;
};

export async function postgresMessageHistory(
  env: Env, input: PostgresMessageHistoryInput, dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const forward = input.afterSequence !== undefined || input.afterPosition !== undefined;
  const requestedLimit = input.limit ?? 50;
  if (input.expandFoldedTo !== undefined
    && (!Number.isSafeInteger(input.expandFoldedTo) || input.expandFoldedTo < 1 || input.expandFoldedTo > MAX_FOLD_EXPANDED_HISTORY_LIMIT)) {
    throw new MessageAuthorityError("invalid_request", 400, "History fold scan limit is invalid");
  }
  const expandCap = !forward && input.order === "position" && input.expandFoldedTo !== undefined
    ? Math.min(MAX_FOLD_EXPANDED_HISTORY_LIMIT, Math.max(requestedLimit, input.expandFoldedTo)) : requestedLimit;

  const { channelId, value: loaded } = await runChannelReadWithCachedRoute(
    env, input, "message-history", dependencies,
    async ({ repository, requestId, channelId: scopedChannelId, actor, route }) => {
      const commonQuery = {
        spaceId: route.spaceId, channelId: scopedChannelId, principal: actor, resolvedPlacement: route.placement,
        messageId: input.messageId, before: input.before, documentEndpoints: input.documentEndpoints,
        beforeSequence: input.beforeSequence, beforePosition: input.beforePosition, beforeMessageId: input.beforeMessageId,
        authorKind: input.senderKind,
      };
      const initial = await repository.history({
        ...commonQuery, requestId, afterSequence: input.afterSequence, order: input.order,
        afterPosition: input.afterPosition, afterMessageId: input.afterMessageId,
        limit: input.limit, ...(expandCap > requestedLimit ? { expandFoldedTo: expandCap } : {}),
      });
      const finish = async <T extends { hasMore: boolean }>(result: T, candidates: Record<string, unknown>[], hasMore: boolean) => {
        await hydrateInlineChannelMediaAttachments(repository, {
          requestId, spaceId: route.spaceId, channelId: scopedChannelId, placement: route.placement, messages: candidates,
        });
        return { result, candidates, hasMore };
      };
      const initialDecoded = initial.messages.map(postgresProductMessage);
      if (expandCap <= requestedLimit || initialDecoded.length === 0) return finish(initial, initialDecoded, initial.hasMore);
      if (initial.foldExpanded) {
        const exp = selectFoldWindow(initialDecoded, requestedLimit, expandCap, !initial.hasMore);
        return finish(initial, exp.messages as Record<string, unknown>[], initial.hasMore || exp.hasMoreFromScan);
      }
      if (!initial.hasMore || selectFoldWindow(initialDecoded, requestedLimit, expandCap, false).visibleBlocks >= requestedLimit) {
        return finish(initial, initialDecoded, initial.hasMore);
      }
      const expandedPage = await repository.history({ ...commonQuery, requestId: `${requestId}:fold`, order: "position", limit: expandCap });
      const exp = selectFoldWindow(expandedPage.messages.map(postgresProductMessage), requestedLimit, expandCap, !expandedPage.hasMore);
      return finish(expandedPage, exp.messages as Record<string, unknown>[], expandedPage.hasMore || exp.hasMoreFromScan);
    },
  );
  const { result, candidates, hasMore: baseHasMore } = loaded;
  const ordered = forward ? candidates : candidates.slice().reverse();
  const selected: typeof candidates = [];
  let pageBytes = 0;
  for (const message of ordered) {
    const bytes = utf8ByteLength(JSON.stringify(message)) + 512;
    if (pageBytes + bytes > 4 * 1024 * 1024) {
      if (selected.length === 0) throw new MessageAuthorityError("history_message_exceeds_page_budget", 413, "Message exceeds the history page byte budget");
      break;
    }
    selected.push(message);
    pageBytes += bytes;
  }
  return {
    channelId, messages: forward ? selected : selected.slice().reverse(),
    hasMore: baseHasMore || selected.length < candidates.length,
    historyHeadSequence: result.historyHeadSequence,
    contentAuthority: { protocolVersion: 1, contentRevision: result.contentRevision },
    principalAckedSequence: result.principalAckedSequence,
    ...(result.principalFreshInkReadState ? { principalFreshInkReadState: result.principalFreshInkReadState } : {}),
    fullHistory: {
      sources: ["postgres-authority", "immutable-payload-objects"],
      independentOfLongLivedProjection: true, admissibleForSteadyState: true, canCompleteWithoutLongLivedProjection: true,
    },
  };
}

export async function postgresMessageEditedSince(
  env: Env,
  input: {
    channelId: string; principal: AuthorityPrincipal; editedAfter: string; maxSequence: number; limit?: number;
    snapshotFromSequence?: number; editedVersions?: Record<string, number>; afterEditedAt?: string; afterSequence?: number;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<{
  entries: Array<{
    message: Record<string, unknown>; notifyAgentsMaxVersion: number | null; notifyMentionScope: string | null;
    notifyingEdits: readonly { version: number; mentionScope: string | null; occurredAt: string; body: string | null; bodyHash: string | null }[];
  }>;
  hasMore: boolean;
  nextCursor?: { editedAt: string; sequence: number };
}> {
  const { value } = await runChannelReadWithCachedRoute(
    env, input, "message-edited-since", dependencies,
    async ({ authorityDatabase, repository, requestId, channelId: scopedChannelId, actor, route }) => {
      const page = await readChannelEditedMessagesSince(authorityDatabase, {
        requestId, spaceId: route.spaceId, channelId: scopedChannelId, principal: actor, resolvedPlacement: route.placement,
        editedAfter: input.editedAfter, maxSequence: input.maxSequence,
        ...(input.limit !== undefined ? { limit: input.limit } : {}),
        ...(input.snapshotFromSequence !== undefined ? { snapshotFromSequence: input.snapshotFromSequence } : {}),
        ...(input.editedVersions !== undefined ? { editedVersions: input.editedVersions } : {}),
        ...(input.afterEditedAt !== undefined ? { afterEditedAt: input.afterEditedAt } : {}),
        ...(input.afterSequence !== undefined ? { afterSequence: input.afterSequence } : {}),
      });
      const entries = page.entries.map((entry) => ({
        message: postgresProductMessage(entry.message),
        notifyAgentsMaxVersion: entry.notifyAgentsMaxVersion,
        notifyMentionScope: entry.notifyMentionScope,
        notifyingEdits: entry.notifyingEdits,
      }));
      await hydrateInlineChannelMediaAttachments(repository, {
        requestId, spaceId: route.spaceId, channelId: scopedChannelId, placement: route.placement,
        messages: entries.map((entry) => entry.message),
      });
      return { entries, hasMore: page.hasMore, ...(page.nextCursor ? { nextCursor: page.nextCursor } : {}) };
    },
  );
  return value;
}

export interface PostgresBatchChannelHistoryTail {
  channelId: string;
  messages: Record<string, unknown>[];
  hasMore: boolean;
  historyHeadSequence: number;
  contentAuthority: { protocolVersion: 1; contentRevision: number };
  emptyMemoryContext?: true;
  pageEdits?: { spaceId: string; messageIds: string[]; edits: unknown[] };
}

export async function postgresBatchChannelHistoryTails(
  env: Env,
  input: { readonly spaceId: string; readonly channelIds: readonly string[]; readonly limit?: number; readonly principal: AuthorityPrincipal },
  dependencies: { database?: AuthorityDatabase } = {},
): Promise<{ tails: PostgresBatchChannelHistoryTail[] }> {
  const actor = principal(input.principal);
  const authorityDatabase = dependencies.database ?? database(env);
  const requestedLimit = input.limit ?? 25;
  const expandCap = MAX_BATCH_FOLD_EXPANDED_HISTORY_LIMIT;
  const requestId = `message-batch-tails:${crypto.randomUUID()}`;
  const result = await readBatchChannelHistoryTails(authorityDatabase, {
    requestId, spaceId: input.spaceId, channelIds: input.channelIds, limit: input.limit,
    ...(expandCap > requestedLimit ? { expandFoldedTo: expandCap } : {}),
    perChannelMaxBytes: BATCH_TAILS_PER_CHANNEL_BUDGET, totalMaxBytes: BATCH_TAILS_TOTAL_BUDGET, principal: actor,
  });
  const decodedByChannel = new Map<string, {
    messages: Record<string, unknown>[]; hasMore: boolean; historyHeadSequence: number;
    contentRevision: number; hasPageEdits?: boolean; emptyMemoryContext?: true;
  }>();
  const setTail = (tail: (typeof result.tails)[number], messages: Record<string, unknown>[], hasMore: boolean) => {
    decodedByChannel.set(tail.channelId, {
      messages, hasMore, historyHeadSequence: tail.historyHeadSequence, contentRevision: tail.contentRevision,
      ...(tail.hasPageEdits !== undefined ? { hasPageEdits: tail.hasPageEdits } : {}),
      ...(tail.emptyMemoryContext ? { emptyMemoryContext: true } : {}),
    });
  };
  const storeFolded = (tail: (typeof result.tails)[number], decoded: Record<string, unknown>[]) => {
    const sel = selectFoldWindow(decoded, requestedLimit, expandCap, !tail.hasMore && !tail.byteTrimmed);
    setTail(tail, sel.messages as Record<string, unknown>[], tail.hasMore || sel.hasMoreFromScan);
  };
  const underfilledChannelIds: string[] = [];
  let phase1EstimatedBytes = 0;
  for (const tail of result.tails) {
    const decoded = tail.messages.map(postgresProductMessage);
    for (const entry of decoded) phase1EstimatedBytes += utf8ByteLength(JSON.stringify(entry)) + 256;
    if (tail.foldExpanded && expandCap > requestedLimit && decoded.length > 0) {
      storeFolded(tail, decoded);
      continue;
    }
    setTail(tail, decoded, tail.hasMore);
    if (!tail.foldExpanded && !tail.byteTrimmed && expandCap > requestedLimit && tail.hasMore && decoded.length > 0
      && selectFoldWindow(decoded, requestedLimit, expandCap, false).visibleBlocks < requestedLimit) {
      underfilledChannelIds.push(tail.channelId);
    }
  }
  const remainingByteBudget = Math.max(0, BATCH_TAILS_TOTAL_BUDGET - phase1EstimatedBytes);
  if (underfilledChannelIds.length > 0 && remainingByteBudget >= 32 * 1024) {
    const expanded = await readBatchChannelHistoryTails(authorityDatabase, {
      requestId: `${requestId}:fold`, spaceId: input.spaceId, channelIds: underfilledChannelIds, limit: expandCap,
      perChannelMaxBytes: BATCH_TAILS_PER_CHANNEL_BUDGET, totalMaxBytes: Math.min(BATCH_TAILS_TOTAL_BUDGET, remainingByteBudget), principal: actor,
    });
    for (const tail of expanded.tails) storeFolded(tail, tail.messages.map(postgresProductMessage));
  }
  const tails: PostgresBatchChannelHistoryTail[] = [];
  let totalBytes = 0;
  for (const tail of result.tails) {
    const resolved = decodedByChannel.get(tail.channelId);
    if (!resolved) continue;
    const kept: Record<string, unknown>[] = [];
    let channelBytes = 0;
    for (let i = resolved.messages.length - 1; i >= 0; i -= 1) {
      const entry = resolved.messages[i]!;
      const bytes = utf8ByteLength(JSON.stringify(entry)) + 256;
      if ((kept.length > 0 && channelBytes + bytes > BATCH_TAILS_PER_CHANNEL_BUDGET) || totalBytes + bytes > BATCH_TAILS_TOTAL_BUDGET) break;
      kept.push(entry);
      channelBytes += bytes;
      totalBytes += bytes;
    }
    if (resolved.messages.length > 0 && kept.length === 0) continue;
    kept.reverse();
    const agentMessageIds = resolved.hasPageEdits === false
      ? kept.filter((e) => (e.from as { kind?: unknown } | undefined)?.kind === "agent" && nonEmpty(e.messageId)).map((e) => e.messageId as string)
      : undefined;
    tails.push({
      channelId: tail.channelId, messages: kept, hasMore: resolved.hasMore || kept.length < resolved.messages.length,
      historyHeadSequence: resolved.historyHeadSequence, contentAuthority: { protocolVersion: 1, contentRevision: resolved.contentRevision },
      ...(resolved.emptyMemoryContext ? { emptyMemoryContext: true } : {}),
      ...(agentMessageIds !== undefined ? { pageEdits: { spaceId: input.spaceId, messageIds: agentMessageIds, edits: [] } } : {}),
    });
  }
  return { tails };
}

export function projectMessageOutlineCandidates(candidates: readonly MessageOutlineCandidate[]): ChannelOutlineEntry[] {
  const entries: ChannelOutlineEntry[] = [];
  const fenceState: MarkdownFenceTracker = { activeFenceChar: null, activeFenceLen: 0 };
  for (const candidate of candidates) {
    if (candidate.authorKind === "system" || candidate.messageKind === "event"
      || candidate.messageKind === CHANNEL_ACTIVITY_MESSAGE_KIND || candidate.messageKind === CHANNEL_QUIET_MESSAGE_KIND) continue;
    const bundle = candidate.payloadBundleBase64 ? decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(candidate.payloadBundleBase64)) : undefined;
    const body = bundle?.body ?? candidate.legacyBody ?? "";
    const metadata = relayV2MessageRichFieldsFromBundle(bundle ?? null).appMetadata;
    if (!body || (metadata && isRetiredPlanActivity(metadata)) || !isOutlineEligibleChannelBody(body, metadata)) continue;
    let headingIndexInMessage = 0;
    let offset = 0;
    while (offset <= body.length) {
      const nl = body.indexOf("\n", offset);
      const heading = scanMarkdownHeadingLine(body.slice(offset, nl === -1 ? body.length : nl), fenceState);
      if (heading && heading.level <= 3) {
        const title = plainOutlineHeadingText(heading.title);
        if (title) {
          entries.push({
            level: heading.level as ChannelOutlineHeadingLevel, title, messageId: candidate.messageId, sequence: candidate.timelineSequence,
            ...(candidate.position ? { position: candidate.position } : {}), headingIndexInMessage: headingIndexInMessage++,
          });
        }
      }
      if (nl === -1) break;
      offset = nl + 1;
    }
  }
  return entries;
}

export async function postgresDocumentWindows(
  env: Env, input: { channelId: string; principal: AuthorityPrincipal; messageIds: readonly string[] },
  dependencies: PostgresMessageDependencies = {},
) {
  const { value } = await runChannelReadWithCachedRoute(env, input, "document-window", dependencies,
    ({ authorityDatabase, requestId, channelId, actor, route }) => readChannelDocumentWindows(authorityDatabase, {
      requestId, spaceId: route.spaceId, channelId, principal: actor, resolvedPlacement: route.placement, messageIds: input.messageIds,
    }));
  return new Map([...value].map(([id, rows]) => [id, rows.map((row) => postgresProductMessage(row) as unknown as ChannelMessage)]));
}

export async function postgresMessageOutline(
  env: Env, input: { channelId: string; principal: AuthorityPrincipal; limit?: number },
  dependencies: PostgresMessageDependencies = {},
): Promise<ChannelOutlineResponse> {
  const { channelId, value: candidates } = await runChannelReadWithCachedRoute(env, input, "message-outline", dependencies,
    ({ repository, requestId, channelId: scopedChannelId, actor, route }) => repository.outlineCandidates({
      requestId, spaceId: route.spaceId, channelId: scopedChannelId, principal: actor, resolvedPlacement: route.placement, limit: input.limit,
    }));
  return { channelId, entries: projectMessageOutlineCandidates(candidates) };
}

function postgresProductThreadSummary(value: unknown): Record<string, unknown> | undefined {
  const summary = plainRecord(value);
  const channelId = nonEmpty(summary?.channelId);
  const updatedAt = nonEmpty(summary?.updatedAt);
  const replyCount = Number(summary?.replyCount);
  if (!summary || !channelId || !updatedAt || !Number.isSafeInteger(replyCount) || replyCount < 0) return undefined;
  const replies = Array.isArray(summary.replies)
    ? summary.replies.map(plainRecord).filter((r): r is Record<string, unknown> => Boolean(r)).slice(0, 2).map(postgresProductMessage) : [];
  return { channelId, updatedAt, replyCount, replies };
}

export function postgresProductMessage(message: Record<string, unknown>): Record<string, unknown> {
  const payload = typeof message.payloadBundleBase64 === "string"
    ? decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(message.payloadBundleBase64)) : null;
  const senderKind = String(message.senderKind || "user");
  const senderId = String(message.senderId || "");
  const rich = relayV2MessageRichFieldsFromBundle(payload);
  const thread = postgresProductThreadSummary(message.threadSummary);
  const tombstoneSender = plainRecord(message.tombstoneSender);
  const editedBy = message.editedAt && !message.recalledAt ? plainRecord(rich.appMetadata?.[LAST_EDITED_BY_METADATA_KEY]) : undefined;
  const qState = !message.recalledAt ? questionnaireStateOf(message.annotations) : undefined;
  const cmdResult = !message.recalledAt ? commandResultOf(message.annotations) : undefined;
  const pos = nonEmpty(message.position);
  const parentId = nonEmpty(message.parentMessageId);
  const fallbackFrom = {
    identityId: senderKind === "user" ? `user:${senderId}` : senderId,
    kind: senderKind, label: senderId, userId: senderKind === "user" ? senderId : "", email: "",
  };
  return {
    messageId: message.messageId, channelId: message.channelId, sequence: message.sequence,
    ...(pos ? { position: pos } : {}), ...(parentId ? { parentMessageId: parentId } : {}),
    ...(rich.afterMessageId ? { afterMessageId: rich.afterMessageId } : {}),
    ...(payload ? messagePublicationEvidence(message) : {}),
    from: payload ? productMessageSenderPresentation(payload.senderSnapshot, senderKind, senderId)
      : tombstoneSender && (senderKind === "user" || senderKind === "agent")
        ? productMessageSenderPresentation(tombstoneSender, senderKind, senderId) : fallbackFrom,
    body: message.recalledAt ? "" : payload?.body ?? "",
    sentAt: message.sentAt,
    ...(message.editedAt && !message.recalledAt ? { editedAt: message.editedAt } : {}),
    ...(message.editedAt && !message.recalledAt && typeof payload?.residual?.editStart === "number"
      && Number.isSafeInteger(payload.residual.editStart) && payload.residual.editStart >= 0 && payload.residual.editStart <= payload.body.length
      ? { editStart: payload.residual.editStart } : {}),
    ...(editedBy ? { editedBy } : {}),
    ...(message.movedAt && !message.recalledAt ? { movedAt: message.movedAt } : {}),
    ...(message.recalledAt ? { recalledAt: message.recalledAt } : {}),
    ...(payload ? {
      messageKind: message.messageKind, payloadSchemaVersion: message.payloadSchemaVersion, senderSnapshot: payload.senderSnapshot,
      ...(Object.prototype.hasOwnProperty.call(payload, "residual") ? { messageResidual: payload.residual } : {}),
      ...(!message.recalledAt && !message.deletedAt ? { bodyHash: message.bodyHash } : {}),
      senderSnapshotDigest: message.senderSnapshotDigest, recordDigest: message.recordDigest,
    } : {}),
    reactions: message.reactions, annotations: message.annotations,
    ...(qState ? { questionnaireState: qState } : {}), ...(cmdResult ? { commandResult: cmdResult } : {}),
    attachments: message.recalledAt || message.deletedAt ? [] : Array.isArray(message.attachments)
      ? message.attachments.map((att: Record<string, unknown>) => ({
          ...att, channelId: message.channelId, messageId: message.messageId,
          kind: attachmentKind(String(att.mimeType ?? ""), String(att.name ?? "")),
        }))
      : message.attachments,
    ...(rich.replyToMessageId ? { replyToMessageId: rich.replyToMessageId } : {}),
    ...(rich.appMetadata ? { metadata: rich.appMetadata } : {}),
    ...(thread ? { thread } : {}),
  };
}

export async function postgresMessageAcknowledge(
  env: Env, channelIdValue: string, input: Record<string, unknown>,
  dependencies: PostgresMessageDependencies & { spaceId?: string } = {},
) {
  const { commandId, actor, requestId, channelId, spaceId, messages } =
    await commandContext(env, channelIdValue, input, "message-ack", dependencies, dependencies.spaceId);
  const sequence = input.sequence === undefined ? undefined : Number(input.sequence);
  const messageId = input.messageId === undefined ? undefined : bounded(input.messageId, "messageId");
  const freshInkSeenBlocks = plainRecord(input.freshInkSeenBlocks) as Record<string, string> | undefined;
  const optFields = {
    ...(input.responded === true ? { responded: true } : {}),
    ...(typeof input.respondedMessageId === "string" ? { respondedMessageId: input.respondedMessageId } : {}),
    ...(typeof input.freshInkSeenAt === "string" ? { freshInkSeenAt: input.freshInkSeenAt } : {}),
    ...(freshInkSeenBlocks ? { freshInkSeenBlocks } : {}),
  };
  const requestDigest = await sha256Hex(canonicalJson({
    channelId, principal: actor, ...(sequence === undefined ? {} : { sequence }), ...(messageId === undefined ? {} : { messageId }), ...optFields,
  }));
  return messages.acknowledge({ requestId, commandId, requestDigest, spaceId, channelId, principal: actor, sequence, messageId, ...optFields });
}

export interface CollaborativeChannelBlockSnapshot {
  crdtState?: Uint8Array; spaceId: string; channelId: string; blockId: string;
  body: string; entityVersion: number; canEdit: boolean; hasAttachments?: boolean;
}

export async function channelDocumentSessionAccess(env: Env, channelId: string, id: string) {
  const { actor, requestId, authorityDatabase, spaceId } = await queryContext(env, { channelId, principal: { kind: "user", id } }, "document.session.access");
  return new PostgresSpaceControlRepository(authorityDatabase, configuredShardId(env)).getChannel({ requestId, spaceId, channelId, principal: actor });
}

async function loadAuthorizedChannelBlockBundle(
  env: Env,
  input: { channelId: string; blockId: string; principal: AuthorityPrincipal; operation: string; requireWrite: boolean; allowAgent?: boolean },
  dependencies: PostgresMessageDependencies = {},
) {
  const { actor, requestId, authorityDatabase, channelId, spaceId, messages } = await queryContext(
    env, { channelId: input.channelId, principal: input.principal }, input.operation, dependencies,
  );
  const blockId = bounded(input.blockId, "blockId");
  const access = await new PostgresSpaceControlRepository(authorityDatabase, configuredShardId(env))
    .getChannel({ requestId, spaceId, channelId, principal: actor });
  if (input.requireWrite) {
    if ((actor.kind !== "user" && !(input.allowAgent === true && actor.kind === "agent")) || !access.canWrite) {
      throw new MessageAuthorityError("channel_write_forbidden", 403, "Channel write permission is required to co-edit blocks");
    }
  } else if (!access.canRead) {
    throw new MessageAuthorityError("channel_read_forbidden", 403, "Channel read permission is required");
  }
  const candidate = await messages.mutationCandidate({
    requestId, spaceId, channelId, messageId: blockId, principal: actor,
    loadDocument: input.operation === "channel-block-yjs-read",
    ...(input.requireWrite ? { family: "edit-message" as const } : { access: "participant" as const }),
  });
  if (candidate.recalledAt) throw new MessageAuthorityError("message_recalled", 409, "Recalled blocks cannot be accessed");
  if (candidate.deletedAt) throw new MessageAuthorityError("message_deleted", 409, "Deleted blocks cannot be accessed");
  return { spaceId, channelId, blockId, candidate, bundle: decodeLocalPayloadBundle(candidate), channel: access.channel };
}

export async function postgresReadVoiceSource(env: Env, input: { channelId: string; blockId: string; principal: AuthorityPrincipal }) {
  const { spaceId, candidate, bundle, channel } = await loadAuthorizedChannelBlockBundle(env, { ...input, operation: "voice-source", requireWrite: false });
  return {
    spaceId, mode: (channel as { mode?: string }).mode,
    authorId: candidate.senderKind === "user" ? candidate.senderId : undefined,
    body: bundle.body, metadata: bundle.residual?.appMetadata,
  };
}

export async function postgresReadChannelBlockText(
  env: Env, input: { channelId: string; blockId: string; principal: AuthorityPrincipal }, dependencies: PostgresMessageDependencies = {},
): Promise<{ spaceId: string; channelId: string; blockId: string; body: string }> {
  const { spaceId, channelId, blockId, bundle } = await loadAuthorizedChannelBlockBundle(
    env, { ...input, operation: "channel-block-text-read", requireWrite: false }, dependencies,
  );
  return { spaceId, channelId, blockId, body: bundle.body };
}

export async function postgresReadCollaborativeChannelBlock(
  env: Env, input: { channelId: string; blockId: string; principal: AuthorityPrincipal; allowAgent?: boolean },
  dependencies: PostgresMessageDependencies = {},
): Promise<CollaborativeChannelBlockSnapshot> {
  const { spaceId, channelId, blockId, candidate, bundle } = await loadAuthorizedChannelBlockBundle(
    env, { ...input, operation: "channel-block-yjs-read", requireWrite: true }, dependencies,
  );
  if (isStreamingBlockMetadata(bundle.residual?.appMetadata)) {
    throw new MessageAuthorityError("block_streaming", 409, "Cannot co-edit a block while it is streaming");
  }
  if (!isCollaborativelyEditableBlock(candidate, blockId, bundle.residual?.appMetadata)) {
    throw new MessageAuthorityError("message_not_editable", 409, "System, app, and card blocks cannot be edited collaboratively");
  }
  return {
    spaceId, channelId, blockId, body: bundle.body,
    ...(candidate.crdtState instanceof Uint8Array ? { crdtState: candidate.crdtState } : {}),
    entityVersion: Number(candidate.entityVersion), canEdit: true,
    hasAttachments: Array.isArray(candidate.attachments) && candidate.attachments.length > 0,
  };
}

const normalizeMessageBodyForMerge = (body: string) => trimOuterChar(body.replace(/\r\n?/gu, "\n"), "\n");

function decodeLocalPayloadBundle(candidate: Record<string, unknown>) {
  if (typeof candidate.payloadBundleBase64 !== "string") {
    throw new MessageAuthorityError("message_payload_not_local", 409, "Archived message payload must be restored before mutation");
  }
  return decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(candidate.payloadBundleBase64));
}

function decodeOptionalPayloadBundle(candidate: Record<string, unknown>) {
  if (typeof candidate.payloadBundleBase64 !== "string" || !candidate.payloadBundleBase64) return undefined;
  try { return decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(candidate.payloadBundleBase64)); } catch { return undefined; }
}

function prepareTombstoneCandidate(env: Env, spaceId: string, actor: MessagePrincipal, candidate: Record<string, unknown>, messageId: string) {
  const decodedBundle = decodeOptionalPayloadBundle(candidate);
  const isDismissibleProblem = actor.kind === "user" && (isDismissibleProblemMessageKind(candidate.messageKind)
    || isDismissibleProblemNoticeMetadata(plainRecord(decodedBundle?.residual?.appMetadata)));
  const gate = tombstoneMutationGate({
    isOriginalAuthor: candidate.senderKind === actor.kind && candidate.senderId === actor.id,
    isStreaming: Boolean(decodedBundle && isStreamingBlockMetadata(decodedBundle.residual?.appMetadata)),
    isCollaborativelyEditable: isCollaborativelyEditableBlock(candidate, messageId, decodedBundle?.residual?.appMetadata) || isDismissibleProblem,
    actorIsUser: actor.kind === "user",
    revisionsFlagEnabled: isBlockRevisionsEnabled(env, spaceId),
  });
  if (gate.verdict === "reject_streaming") throw new MessageAuthorityError("block_streaming", 409, "Cannot remove a block while it is streaming");
  if (gate.verdict === "reject_not_editable") {
    throw new MessageAuthorityError("message_not_editable", 409, "System, app, and card blocks cannot be removed collaboratively");
  }
  return {
    previousBody: decodedBundle?.body ?? null,
    escalatedAuthorOnly: gate.verdict === "allow_author_escalated",
    recordBlockRevision: gate.recordBlockRevision,
  };
}

function buildTombstoneProductMessage(
  candidate: Record<string, unknown>,
  input: {
    messageId: string; channelId: string; sequence: unknown; entityVersion: unknown;
    kind: "recall" | "delete"; recalledAt?: unknown; deletedAt?: unknown;
  },
): Record<string, unknown> {
  const pos = nonEmpty(candidate.position);
  const parentId = nonEmpty(candidate.parentMessageId);
  return {
    messageId: input.messageId, channelId: input.channelId, sequence: input.sequence, entityVersion: input.entityVersion,
    ...(pos ? { position: pos } : {}), ...(parentId ? { parentMessageId: parentId } : {}),
    from: postgresProductMessage(candidate).from, body: "", sentAt: candidate.sentAt,
    ...(input.kind === "delete" ? { deletedAt: input.deletedAt } : { recalledAt: input.recalledAt }),
  };
}

function prepareUpdatedRelayRecord(
  candidate: Record<string, unknown>,
  input: {
    messageId: string; channelId: string; expectedEntityVersion: number; editedAt?: string; body: string;
    senderSnapshot: Record<string, unknown>; residual?: Record<string, unknown>;
    fallbackSenderKind?: string; fallbackSenderId?: string; fallbackSentAt?: string;
  },
) {
  return prepareRelayV2MessageRecord({
    messageId: input.messageId, channelId: input.channelId, timelineSequence: Number(candidate.sequence),
    senderKind: String(candidate.senderKind ?? input.fallbackSenderKind ?? "user"),
    senderId: String(candidate.senderId ?? input.fallbackSenderId ?? ""),
    messageKind: String(candidate.messageKind ?? "xmatrix.message.text"),
    payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
    entityVersion: input.expectedEntityVersion + 1,
    sentAt: String(candidate.sentAt ?? input.fallbackSentAt ?? input.editedAt ?? ""),
    ...(input.editedAt ? { editedAt: input.editedAt } : {}),
    body: input.body, senderSnapshot: input.senderSnapshot,
    ...(input.residual === undefined ? {} : { residual: input.residual }),
  });
}

export async function reanchorTargetInlineComments(
  authorityDatabase: AuthorityDatabase,
  input: {
    readonly requestId: string; readonly spaceId: string; readonly channelId: string; readonly targetMessageId: string;
    readonly targetParentMessageId?: string | null; readonly previousBody: string; readonly nextBody: string; readonly editedAt: string;
  },
): Promise<Record<string, unknown>[]> {
  if (!input.previousBody || input.previousBody === input.nextBody || parseInlineCommentBlock(input.previousBody) || parseInlineCommentBlock(input.nextBody)) {
    return [];
  }
  const candidates = await listTargetInlineCommentCandidates(authorityDatabase, {
    requestId: `${input.requestId}:comment-scan`.slice(0, 200),
    spaceId: input.spaceId, channelId: input.channelId, targetMessageId: input.targetMessageId, targetParentMessageId: input.targetParentMessageId,
  }).catch((error: unknown) => {
    captureServerErrorDiagnostic("message_edit.inline_comment_scan", error, { channelId: input.channelId, targetMessageId: input.targetMessageId });
    return [];
  });
  const updatedFrames: Record<string, unknown>[] = [];
  let project: ReturnType<typeof documentPassageTransform> | undefined;
  for (const commentRow of candidates) {
    const commentBundle = decodeOptionalPayloadBundle(commentRow);
    if (!commentBundle) continue;
    const parsed = parseInlineCommentBlock(commentBundle.body);
    if (!parsed || parsed.targetMessageId !== input.targetMessageId || parsed.status === "resolved" || !parsed.range) continue;
    project ??= documentPassageTransform(input.previousBody, input.nextBody);
    const moved = project(parsed.range);
    const anchorUpdate = moved ? { range: moved.range, quote: moved.text || parsed.quote } : { clearRange: true as const };
    const nextCommentBody = withInlineCommentAnchor(commentBundle.body, anchorUpdate);
    if (nextCommentBody === commentBundle.body) continue;
    try {
      const stored = postgresPreparedMessage(await prepareUpdatedRelayRecord(commentRow, {
        messageId: commentRow.messageId, channelId: input.channelId, expectedEntityVersion: commentRow.entityVersion,
        editedAt: input.editedAt, body: nextCommentBody, senderSnapshot: commentBundle.senderSnapshot,
        ...(commentBundle.residual === undefined ? {} : { residual: commentBundle.residual }),
      }));
      const persisted = await updateInlineCommentAnchorMessage(authorityDatabase, {
        requestId: `${input.requestId}:comment:${commentRow.messageId}`.slice(0, 200),
        spaceId: input.spaceId, channelId: input.channelId, messageId: commentRow.messageId,
        expectedVersion: commentRow.entityVersion, prepared: stored, editedAt: input.editedAt,
      });
      if (!persisted.updated) continue;
      updatedFrames.push(productMessageFromStored(commentRow, stored, {
        editedAt: persisted.editedAt ?? input.editedAt, entityVersion: persisted.entityVersion ?? commentRow.entityVersion + 1,
      }));
    } catch (error: unknown) {
      captureServerErrorDiagnostic("message_edit.inline_comment_reanchor", error, {
        channelId: input.channelId, targetMessageId: input.targetMessageId, commentMessageId: commentRow.messageId,
      });
    }
  }
  return updatedFrames;
}

async function prepareEditedCandidate(
  env: Env,
  input: {
    spaceId: string; channelId: string; messageId: string; actor: MessagePrincipal; candidate: Record<string, unknown>;
    expectedEntityVersion: number; family: "edit-message" | "message-rich-reply-app-metadata";
    incomingBody: unknown; baseBody?: string; fold?: unknown; actorSnapshot?: Record<string, unknown>;
    appMetadata?: unknown; replyToMessageId?: unknown;
  },
) {
  const { spaceId, channelId, messageId, actor, candidate, expectedEntityVersion, family, actorSnapshot } = input;
  const bundle = decodeLocalPayloadBundle(candidate);
  const incomingBody = family === "edit-message"
    ? (input.incomingBody === undefined && input.fold !== undefined ? bundle.body : input.incomingBody) : bundle.body;
  if (typeof incomingBody !== "string" || utf8ByteLength(incomingBody) > 64 * 1024) {
    throw new MessageAuthorityError("invalid_command", 400, "body is invalid");
  }
  const isOriginalAuthor = candidate.senderKind === actor.kind && candidate.senderId === actor.id;
  if (family === "edit-message" && !isOriginalAuthor) {
    if (isStreamingBlockMetadata(bundle.residual?.appMetadata)) {
      throw new MessageAuthorityError("block_streaming", 409, "Cannot co-edit a block while it is streaming");
    }
    if (!isCollaborativelyEditableBlock(candidate, messageId, bundle.residual?.appMetadata)) {
      throw new MessageAuthorityError("message_not_editable", 409, "System, app, and card blocks cannot be edited collaboratively");
    }
  }
  const existingAppMetadata = plainRecord(bundle.residual?.appMetadata);
  const candidateAttachments = Array.isArray(candidate.attachments) ? candidate.attachments : [];
  let body = family === "edit-message" ? canonicalizeAttachmentRefsByList(incomingBody, candidateAttachments) : incomingBody;
  if (family === "edit-message") {
    if (input.baseBody !== undefined) {
      const normalizedBase = canonicalizeAttachmentRefsByList(normalizeMessageBodyForMerge(input.baseBody), candidateAttachments);
      const normalizedCurrent = canonicalizeAttachmentRefsByList(normalizeMessageBodyForMerge(bundle.body), candidateAttachments);
      const normalizedIncoming = canonicalizeAttachmentRefsByList(normalizeMessageBodyForMerge(body), candidateAttachments);
      const lastEditedBy = plainRecord(existingAppMetadata?.[LAST_EDITED_BY_METADATA_KEY]);
      const sameLastWriter = lastEditedBy
        ? (actor.kind === "user"
            ? lastEditedBy.kind === "user" && (lastEditedBy.userId === actor.id || lastEditedBy.identityId === `user:${actor.id}`)
            : actor.kind === "agent" && lastEditedBy.kind === "agent"
              && (lastEditedBy.agentId === actor.id || lastEditedBy.instanceId === actor.id || lastEditedBy.identityId === actor.id))
        : isOriginalAuthor;
      const mergeMode = blockSessionPgMergeMode(normalizedBase === normalizedCurrent, normalizedIncoming === normalizedCurrent, sameLastWriter);
      if (mergeMode === "same_actor_word_merge_or_incoming") {
        if (normalizedIncoming.startsWith(normalizedCurrent)) body = normalizedIncoming;
        else {
          const wordMerge = mergePageWords(`${normalizedBase}\n`, `${normalizedCurrent}\n`, `${normalizedIncoming}\n`);
          if (wordMerge.ok) body = normalizeMessageBodyForMerge(wordMerge.text);
        }
      } else if (mergeMode === "cross_actor_converge_prefer_incoming") {
        const merged = mergePageConverging(`${normalizedBase}\n`, `${normalizedCurrent}\n`, `${normalizedIncoming}\n`, "theirs");
        body = normalizeMessageBodyForMerge(merged.text);
      }
      if (utf8ByteLength(body) > 64 * 1024) throw new MessageAuthorityError("invalid_command", 400, "body is invalid");
    }
    assertMessageAdmission(body, false);
  }
  const existingWorkTarget = existingAppMetadata?.[WORK_TARGET_INSTANCE_KEY];
  const incomingAppMetaRec = plainRecord(input.appMetadata);
  const preservedWorkTarget = typeof existingWorkTarget === "string" ? { [WORK_TARGET_INSTANCE_KEY]: existingWorkTarget } : {};
  const nextAppMetadata = incomingAppMetaRec ? { ...stripCallerWorkTargetMetadata(incomingAppMetaRec), ...preservedWorkTarget } : input.appMetadata;
  const editAppMetadata = family !== "edit-message" ? undefined : (() => {
    let next: Record<string, unknown> | undefined = existingAppMetadata;
    if (!isOriginalAuthor && actorSnapshot) next = { ...next, [LAST_EDITED_BY_METADATA_KEY]: actorSnapshot };
    else if (isOriginalAuthor && next && Object.prototype.hasOwnProperty.call(next, LAST_EDITED_BY_METADATA_KEY)) {
      const { [LAST_EDITED_BY_METADATA_KEY]: _c, ...rest } = next;
      next = Object.keys(rest).length > 0 ? rest : undefined;
    }
    if (input.fold === null && next && Object.prototype.hasOwnProperty.call(next, BLOCK_FOLD_METADATA_KEY)) {
      const { [BLOCK_FOLD_METADATA_KEY]: _cf, ...rest } = next;
      next = Object.keys(rest).length > 0 ? rest : undefined;
    } else if (input.fold !== undefined && input.fold !== null) {
      const normalizedFold = normalizeBlockFold(input.fold, body);
      if (!normalizedFold) throw new MessageAuthorityError("invalid_command", 400, "fold is invalid");
      next = { ...next, [BLOCK_FOLD_METADATA_KEY]: normalizedFold };
    }
    return next;
  })();
  const residual = family === "message-rich-reply-app-metadata"
    ? {
        ...(Object.prototype.hasOwnProperty.call(bundle, "residual") ? bundle.residual : {}),
        ...(input.replyToMessageId === undefined ? {} : { replyToMessageId: input.replyToMessageId }),
        ...(nextAppMetadata === undefined ? {} : { appMetadata: nextAppMetadata }),
      }
    : (() => {
        const nextResidual: Record<string, unknown> = { ...bundle.residual };
        if (bundle.body !== body) nextResidual.editStart = commonAffixLengths(bundle.body, body).prefix;
        else delete nextResidual.editStart;
        if (editAppMetadata) nextResidual.appMetadata = editAppMetadata;
        else delete nextResidual.appMetadata;
        return Object.keys(nextResidual).length > 0 ? nextResidual : undefined;
      })();
  const editedAt = new Date().toISOString();
  const stored = postgresPreparedMessage(await prepareUpdatedRelayRecord(candidate, {
    messageId, channelId, expectedEntityVersion, editedAt, body, senderSnapshot: bundle.senderSnapshot,
    ...(residual === undefined ? {} : { residual }),
  }));
  const editedBy = actorSnapshot ?? plainRecord(candidate.from);
  return {
    bundle, body, incomingBody, editedAt, stored,
    recordBlockRevision: family === "edit-message" && (isBlockRevisionsEnabled(env, spaceId) || !isOriginalAuthor),
    mergeDroppedIncoming: false,
    ...(editedBy ? { editedBy } : {}),
  };
}

export async function postgresMessageMutation(
  env: Env,
  family: "edit-message" | "recall-message" | "delete-message" | "message-reaction" | "message-annotation"
    | "document-comment-annotation" | "message-attachment" | "message-rich-reply-app-metadata",
  input: Record<string, unknown>,
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const { commandId, actor, requestId, channelId, spaceId, messages, authorityDatabase } =
    await commandContext(env, String(input.channelId || ""), input, "message-mutation", dependencies);
  let messageId = trimmedStr(input.messageId) ?? "";
  if (!messageId && family === "message-annotation" && input.action === "remove") {
    messageId = await messages.annotationMessageId({
      requestId, spaceId, channelId, annotationId: bounded(input.annotationId, "annotationId"), principal: actor,
    });
  }
  messageId = bounded(messageId, "messageId");
  const { sealedAttachments: _sa, skipYjsSync: _sys, ...digestInput } = input;
  const requestDigest = await digestPayload({ family, input: digestInput });
  const explicitExpectedVersion = input.expectedEntityVersion !== undefined;
  const maxAttempts = explicitExpectedVersion ? 1 : MAX_MUTATION_CONFLICT_ATTEMPTS;
  let initialCandidateBody: string | undefined;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const candidate = await messages.mutationCandidate({
      requestId, spaceId, channelId, messageId, principal: actor, family, includeDeleted: family === "delete-message",
    });
    const expectedEntityVersion = explicitExpectedVersion ? Number(input.expectedEntityVersion) : Number(candidate.entityVersion);
    const base = { requestId, commandId, requestDigest, spaceId, channelId, messageId, expectedEntityVersion, principal: actor };
    try {
      if (family === "recall-message" || family === "delete-message") {
        const { previousBody, escalatedAuthorOnly, recordBlockRevision } = prepareTombstoneCandidate(env, spaceId, actor, candidate, messageId);
        const kind = family === "recall-message" ? "recall" : "delete";
        const result = await messages.tombstone({
          ...base, ...(escalatedAuthorOnly ? { escalatedAuthorOnly: true } : {}), kind,
          redactedContentHash: REDACTED_CONTENT_HASH, recordBlockRevision, ...(recordBlockRevision ? { previousBody } : {}),
        });
        return {
          ...result, fanoutSpaceId: spaceId,
          tombstoneMessage: buildTombstoneProductMessage(candidate, {
            messageId, channelId, sequence: result.sequence, entityVersion: result.entityVersion,
            kind, recalledAt: result.recalledAt, deletedAt: result.deletedAt,
          }),
        };
      }
      if (family === "edit-message" || family === "message-rich-reply-app-metadata") {
        const actorSnapshot = plainRecord(input.actorSnapshot);
        const effectiveBaseBody = typeof input.baseBody === "string" ? input.baseBody : attempt > 0 ? initialCandidateBody : undefined;
        const preparedEdit = await prepareEditedCandidate(env, {
          spaceId, channelId, messageId, actor, candidate, expectedEntityVersion, family,
          incomingBody: input.body ?? input.voiceTranscript,
          ...(effectiveBaseBody !== undefined ? { baseBody: effectiveBaseBody } : {}),
          ...(input.fold !== undefined ? { fold: input.fold } : {}),
          ...(actorSnapshot ? { actorSnapshot } : {}),
          ...(input.appMetadata !== undefined ? { appMetadata: input.appMetadata } : {}),
          ...(input.replyToMessageId !== undefined ? { replyToMessageId: input.replyToMessageId } : {}),
        });
        if (attempt === 0) initialCandidateBody = preparedEdit.bundle.body;
        const { bundle, body, incomingBody, editedAt, stored, recordBlockRevision, mergeDroppedIncoming } = preparedEdit;
        if (input.voiceTranscript !== undefined && (
          actor.kind !== "user" || candidate.senderKind !== "user" || candidate.senderId !== actor.id
          || !explicitExpectedVersion || input.baseBody !== bundle.body || input.body !== undefined
          || !bundle.body.startsWith("**Voice transcript**") || !body.startsWith("**Voice transcript**")
        )) {
          throw new MessageAuthorityError("message_edit_conflict", 409, "Voice transcript has changed");
        }
        const sourceExecutionId = trimmedStr(input.sourceExecutionId)?.slice(0, 300);
        const diffBase = typeof input.diffPreviousBody === "string" && input.baseBody === bundle.body ? input.diffPreviousBody : bundle.body;
        const editScope = family === "edit-message" && typeof input.body === "string" && (actor.kind === "user" || actor.kind === "agent")
          && (body !== diffBase || input.invocationSelections !== undefined)
          ? effectiveEditMentionScope({ body, from: { kind: candidate.senderKind } }, diffBase) : undefined;
        const launchOnEdit = !!editScope && actor.kind === "user";
        const recoveryOpIds = family === "edit-message" && input.recoveryOpIds !== undefined ? normalizeDocumentRecoveryOpIds(input.recoveryOpIds) : [];
        const treeEdits = input.liveEdits instanceof LiveDocumentEdits && input.baseBody === bundle.body && incomingBody === body
          ? input.liveEdits.edits : undefined;
        let result: Record<string, unknown>;
        try {
          result = await messages.updatePrepared({
            ...base, family, editedAt, prepared: stored, recordBlockRevision, previousBody: bundle.body, nextBody: body,
            ...(treeEdits ? { treeEdits } : {}),
            includeLiveRouting: family === "edit-message",
            wakeMentionScope: editScope ? canonicalEditWakeMentionScope(editScope) : null,
            ...(preparedEdit.editedBy ? { editedBy: preparedEdit.editedBy } : {}),
            ...(recordBlockRevision && sourceExecutionId ? { sourceExecutionId } : {}),
            ...(launchOnEdit ? { launch: true } : {}),
            ...(launchOnEdit && body === incomingBody && input.invocationSelections !== undefined ? { invocationSelections: input.invocationSelections } : {}),
            ...(recoveryOpIds.length > 0 ? { recoveryOpIds, settleRecoveryOpIds: !mergeDroppedIncoming && body !== bundle.body } : {}),
          });
        } catch (updateError: unknown) {
          if (updateError instanceof MessageAuthorityError && updateError.code === "recovery_op_already_settled") {
            throw new MessageAuthorityError(updateError.code, updateError.status, updateError.message, updateError.retryable, updateError.reason, {
              ...updateError.details, currentEntityVersion: Number(candidate.entityVersion), currentBody: bundle.body, rejectedIncomingBody: incomingBody,
            });
          }
          throw updateError;
        }
        if (family !== "edit-message") return result;
        const { liveRouting, ...editResult } = result;
        const editedMessage: Record<string, unknown> = {
          ...productMessageFromStored(candidate, stored, { editedAt: editResult.editedAt, entityVersion: editResult.entityVersion }),
          ...(diffBase !== body ? { previousBody: diffBase } : {}),
        };
        await hydrateInlineChannelMediaAttachments(messages, { requestId, spaceId, channelId, messages: [editedMessage] });
        const reanchoredCommentMessages = bundle.body !== body
          ? await reanchorTargetInlineComments(authorityDatabase, {
              requestId, spaceId, channelId, targetMessageId: messageId,
              targetParentMessageId: typeof candidate.parentMessageId === "string" ? candidate.parentMessageId : null,
              previousBody: bundle.body, nextBody: body,
              editedAt: typeof editResult.editedAt === "string" ? editResult.editedAt : editedAt,
            })
          : [];
        const pos = nonEmpty(candidate.position);
        const parentId = nonEmpty(candidate.parentMessageId);
        return {
          ...editResult, sentAt: String(candidate.sentAt),
          ...(pos ? { position: pos } : {}), ...(parentId ? { parentMessageId: parentId } : {}),
          from: editedMessage.from,
          ...(editedMessage.editedBy ? { editedBy: editedMessage.editedBy } : {}),
          ...(Array.isArray(editedMessage.attachments) ? { attachments: editedMessage.attachments } : {}),
          fanoutSpaceId: spaceId, previousBody: bundle.body, editRouting: editScope,
          ...(liveRouting !== undefined ? { liveRouting } : {}),
          ...(reanchoredCommentMessages.length > 0 ? { reanchoredCommentMessages } : {}),
          editedMessage,
        };
      }
      if (family === "message-reaction") {
        if (actor.kind === "user" && input.actorUserId !== undefined && input.actorUserId !== actor.id) {
          throw new MessageAuthorityError("forbidden", 403, "Reaction actor is invalid");
        }
        return await messages.mutateCollection({
          ...base, kind: "reaction", emoji: bounded(input.emoji, "emoji"), reactorLabel: bounded(input.reactorLabel ?? actor.id, "reactorLabel"),
        });
      }
      if (family === "document-comment-annotation") {
        return await messages.mutateCollection({
          ...base, kind: "document-comment", ...(input.action === "remove" ? { action: "remove" as const } : {}),
          expectedAnnotationVersion: typeof input.expectedAnnotationVersion === "number" ? input.expectedAnnotationVersion : 0,
          annotationId: bounded(input.annotationId, "annotationId"), payload: record(input.payload ?? {}, "payload"),
          authorLabel: bounded(input.authorLabel ?? actor.id, "authorLabel"),
        });
      }
      if (family === "message-annotation") {
        if (actor.kind !== "user" || (input.actorUserId !== undefined && input.actorUserId !== actor.id)) {
          throw new MessageAuthorityError("forbidden", 403, "Annotation actor is invalid");
        }
        const action = input.action === "remove" ? "remove" : "upsert";
        return await messages.mutateCollection({
          ...base, kind: "annotation", action, annotationId: bounded(input.annotationId, "annotationId"),
          ...(action === "remove" ? {} : {
            namespace: bounded(input.namespace, "namespace"), payload: record(input.payload ?? {}, "payload"),
            authorLabel: bounded(input.authorLabel ?? actor.id, "authorLabel"),
          }),
        });
      }
      return await messages.mutateCollection({
        ...base, kind: "attachment", action: input.action === "remove" ? "remove" : "add",
        ...(input.action === "remove"
          ? { attachmentId: bounded(input.attachmentId, "attachmentId") }
          : {
              sealedAttachments: Array.isArray(input.sealedAttachments) ? input.sealedAttachments as Record<string, unknown>[] : undefined,
              attachmentOwnerUserId: bounded(input.actorUserId ?? input.authorityRootUserId ?? actor.id, "attachmentOwnerUserId"),
            }),
      });
    } catch (error) {
      if (!explicitExpectedVersion && error instanceof MessageAuthorityError && error.code === "message_version_conflict" && attempt + 1 < maxAttempts) {
        continue;
      }
      throw error;
    }
  }
  throw new MessageAuthorityError("message_version_conflict", 409, "Message version changed");
}

export type PostgresDocumentPatchPlannedOperation = Exclude<ChunkMutationOp, { readonly kind: "append" }>;

export interface PostgresApplyDocumentPatchBatchInput {
  readonly commandId?: string; readonly channelId: string; readonly operations: readonly PostgresDocumentPatchPlannedOperation[];
  readonly actorSnapshot?: Record<string, unknown>; readonly principal: AuthorityPrincipal;
  readonly expectedContentRevision?: number; readonly settledClearProofOpIds?: readonly string[];
  readonly forceRecordBlockRevision?: boolean; readonly launch?: boolean; readonly invocationSelections?: unknown;
}

interface PreparedPatchCandidateEntry {
  readonly candidate: Record<string, unknown>;
  readonly stored?: ReturnType<typeof postgresPreparedMessage>;
  readonly previousBody?: string;
}

async function prepareDocumentPatchOperations(
  env: Env,
  input: {
    readonly spaceId: string; readonly channelId: string; readonly actor: MessagePrincipal;
    readonly operations: readonly PostgresDocumentPatchPlannedOperation[]; readonly actorSnapshot?: Record<string, unknown>;
    readonly forceRecordBlockRevision?: boolean; readonly launch?: boolean; readonly invocationSelections?: unknown;
    readonly loadCandidate: (messageId: string, family: PatchCandidateFamily) => Promise<Record<string, unknown>>;
    readonly loadCandidates?: (entries: readonly { messageId: string; family: PatchCandidateFamily }[]) => Promise<Map<string, Record<string, unknown>>>;
  },
): Promise<{ readonly preparedOps: PostgresDocumentPatchOperation[]; readonly candidateByMessageId: Map<string, PreparedPatchCandidateEntry> }> {
  const { spaceId, channelId, actor, actorSnapshot, forceRecordBlockRevision } = input;
  const preparedOps: PostgresDocumentPatchOperation[] = [];
  const candidateByMessageId = new Map<string, PreparedPatchCandidateEntry>();
  const normalizedTargets = input.operations.map((op) => ({
    op, messageId: bounded(op.chunkId, "messageId"),
    family: (op.kind === "edit" ? "edit-message" : op.kind === "restore" ? "block-undo" : "recall-message") as PatchCandidateFamily,
  }));
  const preloadedCandidates = input.loadCandidates
    ? await input.loadCandidates(normalizedTargets.map(({ messageId, family }) => ({ messageId, family }))) : undefined;

  for (const { op, messageId, family } of normalizedTargets) {
    const candidate = preloadedCandidates?.get(messageId) ?? await input.loadCandidate(messageId, family);
    const expectedEntityVersion = Number(candidate.entityVersion);
    if (op.kind === "edit") {
      const preparedEdit = await prepareEditedCandidate(env, {
        spaceId, channelId, messageId, actor, candidate, expectedEntityVersion, family: "edit-message",
        incomingBody: op.nextBody, baseBody: op.previousBody, ...(actorSnapshot ? { actorSnapshot } : {}),
      });
      const bodyChanged = preparedEdit.body !== preparedEdit.bundle.body;
      const editSelections = input.operations.length === 1 && input.invocationSelections !== undefined && preparedEdit.body === preparedEdit.incomingBody
        ? input.invocationSelections : undefined;
      const launchOnEdit = actor.kind === "user" && input.launch !== false
        && ((bodyChanged && addedSummonTexts(preparedEdit.bundle.body, preparedEdit.body).length > 0) || editSelections !== undefined);
      preparedOps.push({
        kind: "edit", messageId, expectedEntityVersion, editedAt: preparedEdit.editedAt, prepared: preparedEdit.stored,
        recordBlockRevision: forceRecordBlockRevision === true || preparedEdit.recordBlockRevision,
        previousBody: preparedEdit.bundle.body, nextBody: preparedEdit.body,
        ...(op.nextAttachments !== undefined ? { nextAttachments: op.nextAttachments } : {}),
        wakeMentionScope: !bodyChanged ? null : canonicalEditWakeMentionScope(
          effectiveEditMentionScope({ body: preparedEdit.body, from: { kind: candidate.senderKind } }, preparedEdit.bundle.body),
        ),
        ...(preparedEdit.editedBy ? { editedBy: preparedEdit.editedBy } : {}),
        ...(launchOnEdit ? { launch: true } : {}),
        ...(launchOnEdit && editSelections !== undefined ? { invocationSelections: editSelections } : {}),
      });
      candidateByMessageId.set(messageId, { candidate, stored: preparedEdit.stored, previousBody: preparedEdit.bundle.body });
    } else if (op.kind === "restore") {
      const restoredAt = new Date().toISOString();
      const stored = postgresPreparedMessage(await prepareUpdatedRelayRecord(candidate, {
        messageId, channelId, expectedEntityVersion, editedAt: restoredAt, body: op.nextBody,
        senderSnapshot: plainRecord(candidate.from) ?? actorSnapshot ?? XMATRIX_MESSAGE_SENDER_SNAPSHOT,
        fallbackSenderKind: actor.kind, fallbackSenderId: actor.id, fallbackSentAt: restoredAt,
      }));
      preparedOps.push({
        kind: "restore", messageId, expectedEntityVersion, editedAt: restoredAt, prepared: stored,
        transactionClearProofOpId: op.transactionClearProofOpId,
        recordBlockRevision: forceRecordBlockRevision === true || isBlockRevisionsEnabled(env, spaceId),
        previousBody: null, nextBody: op.nextBody,
        ...(op.nextAttachments !== undefined ? { nextAttachments: op.nextAttachments } : {}),
      });
      candidateByMessageId.set(messageId, { candidate, stored, previousBody: "" });
    } else {
      if (op.expectedEntityVersion !== undefined && op.expectedEntityVersion !== expectedEntityVersion) {
        throw new MessageAuthorityError("message_version_conflict", 409, "Message version changed");
      }
      const preparedRecall = prepareTombstoneCandidate(env, spaceId, actor, candidate, messageId);
      const recordRev = forceRecordBlockRevision === true || preparedRecall.recordBlockRevision;
      preparedOps.push({
        kind: "recall", messageId, expectedEntityVersion,
        ...(preparedRecall.escalatedAuthorOnly ? { escalatedAuthorOnly: true } : {}),
        redactedContentHash: REDACTED_CONTENT_HASH,
        ...(op.clearAttachments === true ? { clearAttachments: true } : {}),
        recordBlockRevision: recordRev,
        ...(recordRev && preparedRecall.previousBody !== undefined ? { previousBody: preparedRecall.previousBody } : {}),
      });
      candidateByMessageId.set(messageId, { candidate });
    }
  }
  return { preparedOps, candidateByMessageId };
}

export async function postgresPrepareAndCommitDocumentPatchInTx(
  env: Env,
  transaction: DatabaseTransaction,
  context: {
    readonly requestId: string; readonly commandId: string; readonly requestDigest: string;
    readonly spaceId: string; readonly channelId: string; readonly actor: MessagePrincipal;
    readonly messages: PostgresMessageRepository; readonly authorityDatabase?: AuthorityDatabase;
  },
  input: PostgresApplyDocumentPatchBatchInput,
): Promise<Record<string, unknown>> {
  const { commandId, requestDigest, spaceId, channelId, actor, messages } = context;
  const actorSnapshot = plainRecord(input.actorSnapshot);
  const { preparedOps, candidateByMessageId } = await prepareDocumentPatchOperations(env, {
    spaceId, channelId, actor, operations: input.operations,
    ...(actorSnapshot ? { actorSnapshot } : {}), forceRecordBlockRevision: input.forceRecordBlockRevision,
    ...(input.launch !== undefined ? { launch: input.launch } : {}),
    ...(input.invocationSelections !== undefined ? { invocationSelections: input.invocationSelections } : {}),
    loadCandidate: (messageId, family) => messages.mutationCandidateInTx(transaction, {
      spaceId, channelId, messageId, principal: actor, family, lock: true, includeDeleted: false,
    }),
    ...(typeof messages.mutationCandidatesInTx === "function"
      ? { loadCandidates: (entries) => messages.mutationCandidatesInTx(transaction, { spaceId, channelId, entries, principal: actor, lock: true }) }
      : {}),
  });
  const committed = await messages.applyDocumentPatchBatchInTx(transaction, {
    commandId, requestDigest, spaceId, channelId, principal: actor, operations: preparedOps,
    ...(input.expectedContentRevision !== undefined ? { expectedContentRevision: input.expectedContentRevision } : {}),
    ...(input.settledClearProofOpIds ? { settledClearProofOpIds: input.settledClearProofOpIds } : {}),
    includeLiveRouting: true,
  });
  const { liveRouting, ...receipt } = committed;
  const editedMessages: { message: Record<string, unknown>; previousBody: string }[] = [];
  const tombstoneMessages: Record<string, unknown>[] = [];
  for (const opResult of committed.operations) {
    const messageId = typeof opResult.messageId === "string" ? opResult.messageId : "";
    const entry = candidateByMessageId.get(messageId);
    if (!entry) continue;
    if ((opResult.kind === "edit" || opResult.kind === "restore") && entry.stored) {
      editedMessages.push({
        message: {
          ...productMessageFromStored(entry.candidate, entry.stored, { recalledAt: null, editedAt: opResult.editedAt, entityVersion: opResult.entityVersion }),
          ...(Array.isArray(opResult.attachments) ? { attachments: opResult.attachments } : {}),
        },
        previousBody: entry.previousBody ?? "",
      });
    } else if (opResult.kind === "recall") {
      tombstoneMessages.push(buildTombstoneProductMessage(entry.candidate, {
        messageId, channelId, sequence: opResult.sequence, entityVersion: opResult.entityVersion, kind: "recall", recalledAt: opResult.recalledAt,
      }));
    }
  }
  await hydrateInlineChannelMediaAttachments(
    {
      inlineChannelMediaSizes: (q) => messages.inlineChannelMediaSizesInTx(transaction, q),
    },
    { requestId: context.requestId, spaceId, channelId, messages: editedMessages.map((e) => e.message) },
  );
  return { ...receipt, fanoutSpaceId: spaceId, editedMessages, tombstoneMessages, ...(liveRouting !== undefined ? { liveRouting } : {}) };
}

function movedProductUpdate(row: unknown, actorSnapshot: Record<string, unknown> | undefined, afterMessageId?: string): Record<string, unknown> | undefined {
  const recordRow = plainRecord(row);
  if (!recordRow) return undefined;
  const { afterMessageId: _staleAfter, ...rest } = postgresProductMessage(recordRow);
  return {
    ...rest, entityVersion: recordRow.entityVersion,
    ...(afterMessageId ? { afterMessageId } : {}),
    ...(actorSnapshot ? { movedBy: actorSnapshot } : {}),
  };
}

export async function postgresMessageMove(
  env: Env, kind: "move-message" | "revert-message-move", input: Record<string, unknown>, dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const ctx = await commandContext(env, String(input.channelId || ""), input, "message-move", dependencies);
  const messageId = bounded(input.messageId, "messageId");
  const actorSnapshot = plainRecord(input.actorSnapshot);
  const rawVer = input.expectedEntityVersion;
  const expectedEntityVersion = typeof rawVer === "number" && Number.isSafeInteger(rawVer) && rawVer >= 1 ? rawVer : undefined;
  const placementFields = {
    ...(typeof input.afterMessageId === "string" ? { afterMessageId: input.afterMessageId } : {}),
    ...(typeof input.underMessageId === "string" ? { underMessageId: input.underMessageId } : {}),
  };
  const requestDigest = await digestPayload({
    kind, channelId: ctx.channelId, messageId, principal: ctx.actor,
    ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}), ...placementFields,
  });
  const moveScope = {
    requestId: ctx.requestId, commandId: ctx.commandId, requestDigest, spaceId: ctx.spaceId, channelId: ctx.channelId,
    messageId, principal: ctx.actor, actorSnapshot, ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}),
  };
  const committed = kind === "move-message"
    ? await ctx.messages.moveMessage({ ...moveScope, ...placementFields })
    : await ctx.messages.revertMessageMove(moveScope);
  const { movedRow, movedChildRows, ...receipt } = committed;
  const movedMessage = movedProductUpdate(movedRow, actorSnapshot, typeof committed.afterMessageId === "string" ? committed.afterMessageId : undefined);
  const movedChildren = Array.isArray(movedChildRows)
    ? movedChildRows.map((child) => movedProductUpdate(child, actorSnapshot)).filter((e): e is Record<string, unknown> => Boolean(e)) : [];
  return { ...receipt, ...(movedMessage ? { movedMessage } : {}), ...(movedChildren.length > 0 ? { movedChildren } : {}) };
}

export async function postgresMessageMoves(
  env: Env, input: { channelId: string; messageId: string; principal: AuthorityPrincipal; limit?: number }, dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const { requestId, channelId, spaceId, actor, messages } = await queryContext(env, input, "message-moves", dependencies);
  const moves = await messages.listMessageMoves({
    requestId, spaceId, channelId, messageId: bounded(input.messageId, "messageId"), principal: actor,
    ...(input.limit !== undefined ? { limit: input.limit } : {}),
  });
  return { channelId, messageId: input.messageId, moves };
}

type EditableRelayPlan = {
  unchanged?: boolean; body?: string; appMetadata?: Record<string, unknown>; digestPayload?: Record<string, unknown>;
};

async function updateEditableRelayMessage<TPlan extends EditableRelayPlan>(
  env: Env,
  input: {
    commandId?: string; channelId: string; messageId: string; principal: AuthorityPrincipal; family: MessageEditFamily;
    bumpContentRevision?: boolean; validateCandidate: (candidate: Record<string, unknown>) => void;
    plan: (bundle: ReturnType<typeof decodeRelayV2MessagePayloadBundle>) => TPlan;
  },
  dependencies: PostgresMessageDependencies,
): Promise<{ plan: TPlan; unchanged: boolean; receipt: Record<string, unknown>; editedMessage?: Record<string, unknown> } | null> {
  const { commandId, actor, requestId, channelId, spaceId, messages } = await commandContext(env, input.channelId, input, input.family, dependencies);
  const messageId = bounded(input.messageId, "messageId");
  let candidate: Record<string, unknown>;
  try {
    candidate = await messages.mutationCandidate({ requestId, spaceId, channelId, messageId, principal: actor, family: input.family });
  } catch (error) {
    if (error instanceof MessageAuthorityError && error.code === "message_not_found") return null;
    throw error;
  }
  input.validateCandidate(candidate);
  const bundle = decodeLocalPayloadBundle(candidate);
  const expectedEntityVersion = Number(candidate.entityVersion);
  const plan = input.plan(bundle);
  if (plan.unchanged) {
    const receipt = { messageId, channelId, sequence: Number(candidate.sequence), entityVersion: expectedEntityVersion, unchanged: true };
    return { plan, unchanged: true, receipt };
  }
  const editedAt = new Date().toISOString();
  const residual = plan.appMetadata
    ? { ...(Object.prototype.hasOwnProperty.call(bundle, "residual") ? bundle.residual : {}), appMetadata: plan.appMetadata }
    : bundle.residual;
  const stored = postgresPreparedMessage(await prepareUpdatedRelayRecord(candidate, {
    messageId, channelId, expectedEntityVersion, editedAt, body: plan.body ?? "", senderSnapshot: bundle.senderSnapshot, residual,
  }));
  const requestDigest = await digestPayload({ family: input.family, messageId, ...plan.digestPayload });
  const receipt = await messages.updatePrepared({
    requestId, commandId, requestDigest, spaceId, channelId, messageId, expectedEntityVersion, principal: actor,
    editedAt, prepared: stored, family: input.family, recordBlockRevision: false,
    ...(input.bumpContentRevision === false ? { bumpContentRevision: false } : {}),
  });
  return {
    plan, unchanged: Number(receipt.entityVersion) <= expectedEntityVersion, receipt,
    editedMessage: productMessageFromStored(candidate, stored, { editedAt: receipt.editedAt, entityVersion: receipt.entityVersion }),
  };
}

async function updateRelayMessageReceipt(env: Env, input: Parameters<typeof updateEditableRelayMessage>[1], dependencies: PostgresMessageDependencies) {
  const updated = await updateEditableRelayMessage(env, input, dependencies);
  return !updated ? null : updated.unchanged ? updated.receipt : { ...updated.receipt, editedMessage: updated.editedMessage };
}

export function postgresMessageUpdateWorkActivity(
  env: Env,
  input: { commandId?: string; channelId: string; messageId: string; principal: AuthorityPrincipal; activity: Extract<ChannelActivity, { kind: "work" }> },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown> | null> {
  return updateRelayMessageReceipt(env, {
    ...input, family: "work-activity-update", bumpContentRevision: input.activity.inProgress !== true,
    validateCandidate(candidate) {
      if (candidate.messageKind !== CHANNEL_ACTIVITY_MESSAGE_KIND || candidate.recalledAt) {
        throw new MessageAuthorityError("message_not_editable", 409, "Message is not an editable work activity");
      }
    },
    plan(bundle) {
      const existing = channelActivityOf(bundle.residual?.appMetadata);
      if (existing?.kind !== "work") throw new MessageAuthorityError("message_not_editable", 409, "Message is not a work activity");
      const next = input.activity;
      if (!existing.inProgress || (next.inProgress && next.steps.length < existing.steps.length) || canonicalJson(existing) === canonicalJson(next)) {
        return { unchanged: true };
      }
      return {
        unchanged: false, body: channelActivityLine(next),
        appMetadata: { xmatrixProvenance: CHANNEL_ACTIVITY_PROVENANCE, xmatrixActivity: next },
        digestPayload: { activity: next },
      };
    },
  }, dependencies);
}

export function postgresMessageUpdateSystemNotice(
  env: Env,
  input: {
    commandId?: string; channelId: string; messageId: string; principal: AuthorityPrincipal;
    source: string; instanceId: string; body: string; appMetadata: Record<string, unknown>;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown> | null> {
  return updateRelayMessageReceipt(env, {
    ...input, family: "system-notice-update", bumpContentRevision: false,
    validateCandidate(candidate) {
      if (candidate.messageKind !== "xmatrix.system.runtime-failure" || candidate.recalledAt) {
        throw new MessageAuthorityError("message_not_editable", 409, "Message is not an editable system notice");
      }
    },
    plan(bundle) {
      const meta = plainRecord(bundle.residual?.appMetadata);
      if (meta?.source !== input.source || meta?.instanceId !== input.instanceId) {
        throw new MessageAuthorityError("message_not_editable", 409, "System notice does not match target instance");
      }
      const appMetadata = { ...meta, xmatrixProvenance: "system_fact", xmatrixSystemNotice: true, ...input.appMetadata };
      if (bundle.body === input.body && canonicalJson(meta) === canonicalJson(appMetadata)) return { unchanged: true };
      return { unchanged: false, body: input.body, appMetadata, digestPayload: { body: input.body, appMetadata } };
    },
  }, dependencies);
}

export interface ChannelEvaluationTraceUpsertInput {
  readonly commandId?: string; readonly channelId: string; readonly evaluationId: string; readonly subjectBlockId?: string | null;
  readonly actorInstanceId: string; readonly actorName: string; readonly principal: AuthorityPrincipal;
  readonly turn: {
    readonly turnId: string; readonly startedAt: string; readonly endedAt: string;
    readonly steps: readonly WorkActivityStep[]; readonly inProgress?: true;
  };
}

type EvalTraceCtx = {
  readonly requestId: string; readonly spaceId: string; readonly channelId: string;
  readonly principal: MessagePrincipal; readonly repo: PostgresBlockEvaluationTraceRepository;
};

async function withEvaluationTraceContext<T>(
  env: Env, input: { readonly channelId: string; readonly principal: AuthorityPrincipal; readonly requestId: string },
  dependencies: PostgresMessageDependencies, work: (ctx: EvalTraceCtx) => Promise<T>,
): Promise<T> {
  const actor = principal(input.principal);
  const { authorityDatabase, channelId, spaceId } = await messageContext(env, input.channelId, input.requestId, dependencies);
  return work({ requestId: input.requestId, spaceId, channelId, principal: actor, repo: new PostgresBlockEvaluationTraceRepository(authorityDatabase) });
}

export function postgresUpsertChannelEvaluationTrace(
  env: Env, input: ChannelEvaluationTraceUpsertInput, dependencies: PostgresMessageDependencies = {},
): Promise<UpsertBlockEvaluationTraceResult> {
  const requestId = `eval-trace-upsert:${input.commandId ?? crypto.randomUUID()}`.slice(0, 200);
  return withEvaluationTraceContext(env, { ...input, requestId }, dependencies, ({ repo, ...base }) => repo.upsert({
    ...base, evaluationId: bounded(input.evaluationId, "evaluationId"), subjectBlockId: input.subjectBlockId ?? null,
    actorInstanceId: bounded(input.actorInstanceId, "actorInstanceId"), actorName: bounded(input.actorName, "actorName", 200), turn: input.turn,
  }));
}

export function postgresSettleChannelEvaluationTracesForInstance(
  env: Env, input: { readonly commandId?: string; readonly channelId: string; readonly actorInstanceId: string; readonly principal: AuthorityPrincipal },
  dependencies: PostgresMessageDependencies = {},
): Promise<BlockEvaluationTraceRecord[]> {
  const requestId = `eval-trace-settle:${input.commandId ?? crypto.randomUUID()}`.slice(0, 200);
  return withEvaluationTraceContext(env, { ...input, requestId }, dependencies, ({ repo, ...base }) =>
    repo.settleRunningForInstance({ ...base, actorInstanceId: bounded(input.actorInstanceId, "actorInstanceId") }));
}

export async function postgresListChannelEvaluationTraces(
  env: Env, input: { channelId: string; principal: AuthorityPrincipal; limit?: number }, dependencies: PostgresMessageDependencies = {},
): Promise<BlockEvaluationTraceRecord[]> {
  const { value } = await runChannelReadWithCachedRoute(env, input, "eval-trace-list", dependencies,
    ({ authorityDatabase, requestId, channelId, actor, route }) => new PostgresBlockEvaluationTraceRepository(authorityDatabase).list({
      requestId, spaceId: route.spaceId, channelId, principal: actor,
      placement: { spaceId: route.spaceId, shardId: route.placement.shardId, placementEpoch: route.placement.placementEpoch }, limit: input.limit,
    }));
  return value;
}

export async function postgresMessageUpdateAppFact<TMerge extends { body: string; appMetadata: Record<string, unknown>; unchanged?: boolean }>(
  env: Env,
  input: {
    commandId: string; channelId: string; messageId: string; appAuthorId?: string; xmatrixAuthor?: true;
    principal: AuthorityPrincipal; merge: (existingMetadata: Record<string, unknown> | undefined) => TMerge;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<{ outcome: TMerge; unchanged: boolean; editedMessage?: Record<string, unknown>; receipt: Record<string, unknown> } | null> {
  const isXmatrixAuthor = input.xmatrixAuthor === true;
  const expectedAppAuthorId = input.appAuthorId ?? "github";
  const updated = await updateEditableRelayMessage(env, {
    ...input,
    family: !isXmatrixAuthor && expectedAppAuthorId === "github" ? "github-fact-update" : "app-fact-update",
    validateCandidate(candidate) {
      const expectedKind = isXmatrixAuthor ? "system" : "app";
      const expectedId = isXmatrixAuthor ? XMATRIX_SYSTEM_AUTHOR_ID : expectedAppAuthorId;
      if (candidate.senderKind !== expectedKind || candidate.senderId !== expectedId || candidate.recalledAt) {
        const label = isXmatrixAuthor ? "xMatrix" : expectedAppAuthorId;
        throw new MessageAuthorityError("message_not_editable", 409, `Message is not an editable ${label} fact block`);
      }
    },
    plan(bundle) {
      const existingMetadata = plainRecord(bundle.residual?.appMetadata);
      const outcome = input.merge(existingMetadata);
      if (outcome.unchanged) return { unchanged: true, outcome };
      const appMetadata = { ...existingMetadata, ...outcome.appMetadata };
      if (!isXmatrixAuthor && !hasValidAppMessagePresentation(appMetadata)) {
        throw new MessageAuthorityError("invalid_app_message_presentation", 400, "App-authored fact updates must preserve a structured presentation");
      }
      return { unchanged: false, outcome, body: outcome.body, appMetadata, digestPayload: { body: outcome.body, appMetadata: outcome.appMetadata } };
    },
  }, dependencies);
  if (!updated) return null;
  return {
    outcome: updated.plan.outcome, unchanged: updated.unchanged, receipt: updated.receipt,
    ...(updated.editedMessage ? { editedMessage: updated.editedMessage } : {}),
  };
}

export function postgresMessageSystemAnnotation(
  env: Env, input: { channelId: string; spaceId?: string; messageId: string; namespace: string; annotationId: string; payload: Record<string, unknown> },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown> | null> {
  return postgresMessagePatchSystemAnnotation(env, {
    channelId: input.channelId, ...(input.spaceId ? { spaceId: input.spaceId } : {}),
    messageId: input.messageId, namespace: input.namespace, annotationId: input.annotationId, transform: () => input.payload,
  }, dependencies);
}

export async function postgresMessagePatchSystemAnnotation(
  env: Env,
  input: {
    channelId: string; spaceId?: string; messageId: string; namespace: string; annotationId: string;
    transform: (previousPayload: Record<string, unknown> | undefined) => Record<string, unknown> | null;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown> | null> {
  const { requestId, channelId, spaceId, messages } = await messageContext(
    env, input.channelId, `message-system-annotation:${crypto.randomUUID()}`, dependencies, input.spaceId,
  );
  const annotation = await messages.patchSystemAnnotation({
    requestId, spaceId, channelId, messageId: input.messageId, namespace: input.namespace, annotationId: input.annotationId, transform: input.transform,
  });
  if (annotation && input.namespace === COMMAND_RESULT_ANNOTATION_NAMESPACE) {
    const receipt = plainRecord(plainRecord(annotation.payload)?.connectorReceipt);
    if (typeof receipt?.appId === "string") {
      await armAppResultRetention(env, spaceId, receipt.appId).catch((error: unknown) =>
        console.warn("App result retention could not be armed", { error: error instanceof Error ? error.message : String(error) }));
    }
  }
  return annotation;
}

function questionnaireRoute(encoded: string | null, fromLedger: boolean) {
  if (!encoded) return undefined;
  const payload = decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(encoded));
  const metadata = plainRecord(relayV2MessageRichFieldsFromBundle(payload).appMetadata);
  if (metadata?.kind !== HARNESS_QUESTIONNAIRE_KIND || (metadata.nornRequest && !fromLedger)) return undefined;
  const targetInstanceId = trimmedStr(plainRecord(payload?.senderSnapshot)?.instanceId);
  const requestKey = trimmedStr(metadata.requestKey) || trimmedStr(metadata.toolUseId);
  return targetInstanceId && requestKey ? { targetInstanceId, requestKey } : undefined;
}

export async function postgresSettleQuestionnaire(
  env: Env,
  input: { channelId: string; messageId: string } & (
    | { settlement: QuestionnaireState & { state: "cancelled" }; askedByInstanceId: string }
    | ({ settlement: { state: "answered"; answers: Record<string, string[]> } } & ({ participant: AuthorityPrincipal } | { harnessProgramId: string }))
  ),
  dependencies: PostgresMessageDependencies = {},
) {
  if ("harnessProgramId" in input && input.harnessProgramId !== harnessProgramId(input.messageId)) return null;
  const { requestId, channelId, spaceId, messages } = await messageContext(
    env, input.channelId, `message-questionnaire-settle:${crypto.randomUUID()}`, dependencies,
  );
  return messages.settleQuestionnaire({
    requestId, spaceId, channelId, messageId: input.messageId, settlement: input.settlement,
    ...("askedByInstanceId" in input ? { askedByInstanceId: input.askedByInstanceId } : {
      answerRoute: (payload: string | null) => questionnaireRoute(payload, "harnessProgramId" in input),
      ...("participant" in input ? { participant: principal(input.participant) } : {}),
    }),
    requestDigest: await sha256Hex(JSON.stringify([input.messageId, input.settlement])),
  });
}

export async function postgresMessageAnnotations(
  env: Env,
  input: { channelId: string; namespace?: string; annotationId?: string; messageId?: string; afterCreatedAt?: string; principal: AuthorityPrincipal },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const { actor, requestId, channelId, spaceId, messages } = await queryContext(env, input, "message-annotations", dependencies);
  return messages.listAnnotations({
    requestId, spaceId, channelId, principal: actor,
    namespace: input.namespace, annotationId: input.annotationId, messageId: input.messageId, afterCreatedAt: input.afterCreatedAt,
  });
}

async function withChannelMessages<T>(
  env: Env, channelId: string, op: string, dependencies: PostgresMessageDependencies,
  run: (ctx: { requestId: string; spaceId: string; channelId: string; messages: PostgresMessageRepository }) => Promise<T>,
): Promise<T> {
  return run(await messageContext(env, channelId, `${op}:${crypto.randomUUID()}`, dependencies));
}

export function postgresMessageLiveDeliveryRouting(env: Env, channelId: string, messageId: string, dependencies: PostgresMessageDependencies = {}) {
  return withChannelMessages(env, channelId, "message-live-routing", dependencies,
    ({ messages, ...base }) => messages.liveDeliveryRouting({ ...base, messageId }));
}

export function postgresMessageLiveRecipientUserIds(env: Env, channelId: string, dependencies: PostgresMessageDependencies = {}) {
  return withChannelMessages(env, channelId, "message-live-recipients", dependencies,
    ({ messages, ...base }) => messages.liveRecipientUserIds(base));
}

export function postgresMessageLiveAgentPresence(
  env: Env, channelId: string, dependencies: PostgresMessageDependencies = {}, instanceIds?: readonly string[],
) {
  return withChannelMessages(env, channelId, "message-live-agent-presence", dependencies,
    ({ messages, ...base }) => messages.liveAgentPresence({ ...base, ...(instanceIds?.length ? { instanceIds } : {}) }));
}

export function postgresMessageLiveAudience(env: Env, channelId: string, dependencies: PostgresMessageDependencies = {}) {
  return withChannelMessages(env, channelId, "message-live-audience", dependencies,
    ({ messages, ...base }) => messages.liveAudience(base));
}

export async function postgresMessageRepairSenderSnapshots(
  env: Env, input: Record<string, unknown>, dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const { commandId, actor, requestId, channelId, spaceId, messages } =
    await commandContext(env, String(input.channelId || ""), input, "message-sender-repair", dependencies);
  if (actor.kind !== "user") throw new MessageAuthorityError("invalid_command", 400, "Repair principal is invalid");
  const identity = record(input.identity, "identity");
  const agentId = bounded(identity.agentId, "identity.agentId");
  const agentName = bounded(identity.agentName, "identity.agentName");
  const instanceId = bounded(identity.instanceId, "identity.instanceId");
  const channelInstanceId = bounded(identity.channelInstanceId, "identity.channelInstanceId");
  const ownerUserId = bounded(identity.userId, "identity.userId");
  if (!agentId.startsWith(`agent:${ownerUserId}:`) || !Array.isArray(input.repairs) || input.repairs.length < 1 || input.repairs.length > 64) {
    throw new MessageAuthorityError("invalid_command", 400, "Agent identity repair is invalid");
  }
  const requested = input.repairs.map((entry, index) => {
    const repair = record(entry, `repairs[${index}]`);
    return {
      messageId: bounded(repair.messageId, `repairs[${index}].messageId`),
      expectedRecordDigest: bounded(repair.expectedRecordDigest, `repairs[${index}].expectedRecordDigest`),
    };
  });
  if (new Set(requested.map((e) => e.messageId)).size !== requested.length) {
    throw new MessageAuthorityError("invalid_command", 400, "Repair message ids must be unique");
  }
  const instanceLabel = `${agentName}:${channelInstanceId}`;
  const expectedFacts: readonly [string, string, boolean][] = [
    ["identityId", agentId, false], ["agentId", agentId, false], ["kind", "agent", false],
    ["agentName", agentName, true], ["name", agentName, true], ["instanceId", instanceId, false],
    ["channelInstanceId", channelInstanceId, false], ["instanceLabel", instanceLabel, false],
    ["label", instanceLabel, true], ["userId", ownerUserId, false],
  ];
  const prepared = [];
  for (const repair of requested) {
    const candidate = await messages.senderRepairCandidate({ requestId, spaceId, channelId, messageId: repair.messageId, principal: actor });
    const badCandidate = candidate.senderKind !== "agent" || candidate.senderId !== agentId
      || candidate.recordDigest !== repair.expectedRecordDigest || typeof candidate.payloadBundleBase64 !== "string";
    if (badCandidate) {
      throw new MessageAuthorityError("sender_snapshot_repair_conflict", 409, "Agent sender repair no longer matches canonical message authority");
    }
    const bundle = decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(candidate.payloadBundleBase64 as string));
    const existing = bundle.senderSnapshot;
    const incompatible = expectedFacts.some(([k, exp, allowUnk]) =>
      existing[k] !== undefined && existing[k] !== exp && !(allowUnk && existing[k] === "Unknown agent"));
    if (incompatible) {
      throw new MessageAuthorityError("sender_snapshot_repair_conflict", 409, "Agent sender snapshot already carries different identity facts");
    }
    const next = await prepareUpdatedRelayRecord(candidate, {
      messageId: repair.messageId, channelId, expectedEntityVersion: Number(candidate.entityVersion),
      editedAt: candidate.editedAt ? String(candidate.editedAt) : undefined, body: bundle.body,
      senderSnapshot: {
        ...existing, identityId: agentId, kind: "agent", agentId, agentName, name: agentName,
        label: instanceLabel, userId: ownerUserId, instanceId, channelInstanceId, instanceLabel,
      },
      ...(Object.prototype.hasOwnProperty.call(bundle, "residual") ? { residual: bundle.residual! } : {}),
    });
    prepared.push({
      messageId: repair.messageId, expectedEntityVersion: Number(candidate.entityVersion),
      expectedRecordDigest: repair.expectedRecordDigest, prepared: postgresPreparedMessage(next),
    });
  }
  const requestDigest = await sha256Hex(canonicalJson({
    commandId, channelId, identity: { agentId, agentName, instanceId, channelInstanceId, userId: ownerUserId }, repairs: requested,
  }));
  return messages.repairSenderSnapshots({
    requestId, commandId, requestDigest, spaceId, channelId, principal: actor, agentId, repairedAt: new Date().toISOString(), repairs: prepared,
  });
}

function searchSnippet(text: string, at: number, length: number): string {
  const start = Math.max(0, at - Math.max(Math.floor((SEARCH_SNIPPET_CHARS - length) / 2), 0));
  const end = Math.min(text.length, start + SEARCH_SNIPPET_CHARS);
  return `${start > 0 ? "…" : ""}${text.slice(start, end).replace(/\s+/g, " ")}${end < text.length ? "…" : ""}`;
}

function searchSenderLabel(snapshot: Record<string, unknown> | undefined): string {
  for (const key of ["label", "name", "agentName"]) {
    const value = snapshot?.[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return "";
}

export function matchMessageSearchCandidate(candidate: MessageSearchCandidate, needle: string, agentName?: string): MessageSearchHit | null {
  const bundle = candidate.payloadBundleBase64 ? decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(candidate.payloadBundleBase64)) : undefined;
  const senderLabel = searchSenderLabel(bundle?.senderSnapshot);
  if (agentName !== undefined) {
    const wanted = agentName.toLocaleLowerCase();
    const matched = ["agentName", "name"].some((k) => {
      const v = bundle?.senderSnapshot?.[k];
      return typeof v === "string" && v.toLocaleLowerCase() === wanted;
    });
    if (!matched) return null;
  }
  const body = bundle?.body ?? candidate.legacyBody ?? "";
  const bodyAt = body.toLocaleLowerCase().indexOf(needle);
  const attachmentName = bodyAt < 0 ? (candidate.attachmentNames ?? []).find((name) => name.toLocaleLowerCase().includes(needle)) ?? "" : "";
  const senderAt = bodyAt < 0 && !attachmentName ? senderLabel.toLocaleLowerCase().indexOf(needle) : -1;
  if (bodyAt < 0 && !attachmentName && senderAt < 0) return null;
  const field = bodyAt >= 0 ? "body" : attachmentName ? "attachment" : "sender";
  return {
    kind: "message", entityId: candidate.messageId, entityVersion: candidate.entityVersion,
    matchTier: "verified_substring", field, fieldPriority: field === "body" ? 0 : field === "attachment" ? 1 : 2,
    searchRankSeq: candidate.searchRankSequence,
    snippet: bodyAt >= 0 ? searchSnippet(body, bodyAt, needle.length) : attachmentName || searchSnippet(body, 0, 0),
    channelId: candidate.channelId, messageId: candidate.messageId, timelineSequence: candidate.timelineSequence,
    senderLabel, sentAt: candidate.sentAt,
  };
}

export async function postgresMessageSearch(
  env: Env,
  input: {
    spaceId: string; query: string; resumeToken?: string; principal: AuthorityPrincipal;
    channelId?: string; from?: { kind: "user"; userId: string } | { kind: "agent"; name: string };
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<MessageSearchPage> {
  const needle = input.query.trim().toLocaleLowerCase();
  if ((!needle && !input.channelId && !input.from) || needle.length > 200) {
    throw new MessageAuthorityError("invalid_request", 400, "Search query is invalid");
  }
  const agentName = input.from?.kind === "agent" ? input.from.name : undefined;
  const repository = new PostgresMessageRepository(dependencies.database ?? database(env), dependencies.requestScoped === true);
  const budget = input.resumeToken ? SEARCH_RESUME_BUDGET : SEARCH_FIRST_BUDGET;
  let beforeRank = input.resumeToken;
  let scanned = 0;
  const results: MessageSearchHit[] = [];
  while (scanned < budget && results.length < SEARCH_RESULT_LIMIT) {
    const requested = Math.min(SEARCH_CANDIDATE_PAGE, budget - scanned);
    const candidates = await repository.searchCandidates({
      requestId: `message-search:${crypto.randomUUID()}`, spaceId: bounded(input.spaceId, "spaceId"), principal: principal(input.principal),
      beforeRank, ...(input.channelId ? { channelId: input.channelId } : {}),
      ...(input.from ? { authorKind: input.from.kind } : {}), ...(input.from?.kind === "user" ? { authorId: input.from.userId } : {}),
      limit: requested,
    }).catch((error: unknown) => {
      recordMessageSearchFailure(error, {
        channelFiltered: Boolean(input.channelId), authorFilter: input.from?.kind ?? "none",
        resumed: Boolean(input.resumeToken), cursorPresent: Boolean(beforeRank), scanned, requested,
      });
      throw error;
    });
    for (const candidate of candidates) {
      scanned += 1;
      beforeRank = candidate.searchRankSequence;
      const hit = matchMessageSearchCandidate(candidate, needle, agentName);
      if (hit) results.push(hit);
      if (results.length >= SEARCH_RESULT_LIMIT) break;
    }
    if (results.length < SEARCH_RESULT_LIMIT && candidates.length < requested) return { results, execution: "proven" };
  }
  return { results, execution: "budget_exhausted", ...(beforeRank ? { resumeToken: beforeRank } : {}) };
}

export async function postgresBlockHistory(
  env: Env, input: { channelId: string; blockId: string; principal: AuthorityPrincipal; limit?: number },
  dependencies: PostgresMessageDependencies = {},
): Promise<{
  blockId: string; channelId: string; homeContainerId: string;
  currentVersion: number; recalledAt: string | null; revisions: BlockRevisionRecord[];
}> {
  const { actor, requestId, channelId, spaceId, messages } = await queryContext(env, input, "block-history", dependencies);
  assertBlockRevisionsEnabled(env, spaceId);
  return messages.listBlockRevisions({
    requestId, spaceId, channelId, blockId: bounded(input.blockId, "blockId"), principal: actor,
    ...(input.limit !== undefined ? { limit: input.limit } : {}),
  });
}

export async function postgresListSettledDocumentOpIds(
  env: Env, input: { channelId: string; blockId: string; principal: AuthorityPrincipal; opIds: readonly string[] },
  dependencies: PostgresMessageDependencies = {},
): Promise<{ blockId: string; channelId: string; currentVersion: number; settledRecoveryOpIds: string[] }> {
  const { actor, requestId, channelId, spaceId, authorityDatabase } = await queryContext(env, input, "settled-ops", dependencies);
  return new PostgresDocumentSettledOpsRepository(authorityDatabase).listSettledDocumentOpIds({
    requestId, spaceId, channelId, blockId: bounded(input.blockId, "blockId"), principal: actor, opIds: normalizeDocumentRecoveryOpIds(input.opIds),
  });
}

export async function postgresBlockUndo(
  env: Env,
  input: { commandId: string; channelId: string; blockId: string; principal: AuthorityPrincipal; targetRevision?: number; expectedEntityVersion?: number },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const { commandId, actor, requestId, channelId, spaceId, messages } = await commandContext(env, input.channelId, input, "block-undo", dependencies);
  assertBlockRevisionsEnabled(env, spaceId);
  const blockId = bounded(input.blockId, "blockId");
  const preflight = await messages.readBlockUndoTarget({
    requestId, spaceId, channelId, blockId, principal: actor,
    ...(input.targetRevision !== undefined ? { targetRevision: input.targetRevision } : {}),
  });
  if (input.expectedEntityVersion !== undefined && preflight.currentVersion !== Number(input.expectedEntityVersion)) {
    throw new MessageAuthorityError(
      "block_undo_conflict", 409,
      `Block ${blockId} was concurrently modified (current v${preflight.currentVersion}, expected v${input.expectedEntityVersion})`,
    );
  }
  const target = preflight.targetRevision;
  if (!target) {
    const msg = input.targetRevision !== undefined
      ? `Revision v${input.targetRevision} is not available for block ${blockId}`
      : `Block ${blockId} has no earlier revision to undo to`;
    throw new MessageAuthorityError("block_undo_unavailable", 409, msg);
  }
  if (preflight.currentRevision && target.revision === preflight.currentRevision.revision) {
    throw new MessageAuthorityError("block_undo_unavailable", 409, `Block ${blockId} is already at revision v${target.revision}`);
  }
  if (typeof target.payloadBundleBase64 !== "string" || !target.payloadBundleBase64) {
    throw new MessageAuthorityError(
      "block_revision_unrestorable", 409,
      `Revision v${target.revision} of block ${blockId} is a redacted tombstone and cannot be restored`,
    );
  }
  const candidate = preflight.candidate;
  const targetBundle = decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(target.payloadBundleBase64));
  const previousBody = decodeOptionalPayloadBundle(candidate)?.body ?? null;
  const restoredAt = new Date().toISOString();
  const stored = postgresPreparedMessage(await prepareUpdatedRelayRecord(candidate, {
    messageId: blockId, channelId, expectedEntityVersion: preflight.currentVersion, editedAt: restoredAt,
    body: targetBundle.body, senderSnapshot: targetBundle.senderSnapshot,
    ...(targetBundle.residual === undefined ? {} : { residual: targetBundle.residual }),
  }));
  const requestDigest = await sha256Hex(canonicalJson({
    family: "block-undo", channelId, blockId, targetRevision: target.revision, expectedEntityVersion: preflight.currentVersion,
  }));
  const result = await messages.undoBlockRevision({
    requestId, commandId, requestDigest, spaceId, channelId, messageId: blockId,
    expectedEntityVersion: preflight.currentVersion, principal: actor, prepared: stored, restoredAt,
    targetRevisionNumber: target.revision, previousBody, restoredBody: targetBundle.body,
  });
  return {
    ...result, fanoutSpaceId: spaceId,
    restoredMessage: productMessageFromStored(candidate, stored, { editedAt: result.editedAt, recalledAt: null, entityVersion: result.entityVersion }),
  };
}
