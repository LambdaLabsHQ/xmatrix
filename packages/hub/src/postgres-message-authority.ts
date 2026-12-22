import { LiveDocumentEdits } from "./document-live-edits";
import { hydrateInlineChannelMediaAttachments } from "./inline-channel-media-attachments";
import type { ChunkMutationOp } from "./channel-document-adapter";
import {
  addedSummonTexts,
  canonicalEditWakeMentionScope,
  effectiveEditMentionScope,
} from "./runtime-transport/channel-message-frame";
import { reportPostgresConflict } from "./postgres-conflict-diagnostic";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import { recordMessageSearchFailure } from "./postgres-request-failure";
import {
  DatabaseCommitUnknownError,
  DatabasePlacementStaleError,
  ContentControlError,
  MessageAuthorityError,
  PostgresBlockEvaluationTraceRepository,
  PostgresDocumentSettledOpsRepository,
  type UpsertBlockEvaluationTraceResult,
  PostgresMessageRepository,
  PostgresSpaceControlRepository,
  normalizeDocumentRecoveryOpIds,
  listTargetInlineCommentCandidates,
  updateInlineCommentAnchorMessage,
  DEFAULT_BATCH_TAIL_PER_CHANNEL_MAX_BYTES,
  DEFAULT_BATCH_TAIL_TOTAL_MAX_BYTES,
  readBatchChannelHistoryTails,
  readChannelDocumentWindows,
  readChannelEditedMessagesSince,
  SpaceControlError,
  type AuthorityDatabase,
  type DatabaseTransaction,
  type DingTalkEffectAuthority,
  type AuthorityDatabaseSession,
  type AppendPostgresMessage,
  type MessageEditFamily,
  type MessagePrincipal,
  type BlockRevisionRecord,
  type PostgresDocumentPatchOperation,
  type PostgresMessageSenderIdentity,
  type PostgresMessageAgentRunIdentity,
  type PostgresMessagePlacement,
  type SpacePlacement,
  type MessageOutlineCandidate,
  type MessageSearchCandidate,
  XMATRIX_SYSTEM_AUTHOR_ID,
} from "@xmatrix/db";

import type { AppendMessageCommand, AuthorityPrincipal } from "./product-message-command";
import { blockSessionPgMergeMode, trimOuterChar } from "@xmatrix/core-mbt";
import { commonAffixLengths, activityMessageKind, agentAvatarUrlFromMetadata, agentModelLabel, attachmentKind, BLOCK_FOLD_METADATA_KEY, BROWSER_PAGE_METADATA_KEY, CHANNEL_ACTIVITY_MESSAGE_KIND, CHANNEL_ACTIVITY_PROVENANCE, CHANNEL_CONTROL_CONTRACT, CHANNEL_QUIET_MESSAGE_KIND, channelActivityLine, channelActivityOf, COMMAND_RESULT_ANNOTATION_NAMESPACE, evaluateMessageAdmission, hasValidAppMessagePresentation, isDismissibleProblemMessageKind, isDismissibleProblemNoticeMetadata, isNornAskProgramMessage, MAX_BATCH_FOLD_EXPANDED_HISTORY_LIMIT, MAX_FOLD_EXPANDED_HISTORY_LIMIT, mergePageConverging, mergePageWords, messagePublicationEvidence, normalizeAgentPresetRuntime, normalizeBlockFold,
  voiceHandoffOf, voiceBlockOf, HARNESS_QUESTIONNAIRE_KIND, harnessProgramId, isQuestionnaireAnswerMetadata, extractAgentInboxWakeSpec, AGENT_INBOX_INSTRUCTIONS, AGENT_INSTRUCTION_MESSAGE_KINDS, COLLABORATOR_INSTRUCTION_MESSAGE_KIND, plainRecord, questionnaireStateOf, commandResultOf, isOutlineEligibleChannelBody, isRetiredPlanActivity, parseInlineCommentBlock, plainOutlineHeadingText, scanMarkdownHeadingLine, selectFoldAwareHistoryWindow, SettledCache, sha256Hex, tombstoneMutationGate, utf8ByteLength, withInlineCommentAnchor, type AgentModelInfo, type BlockEvaluationTraceRecord, type ChannelActivity, type ChannelOutlineEntry, type ChannelOutlineHeadingLevel, type ChannelOutlineResponse, type FoldableHistoryMessageLike, type MarkdownFenceTracker, type MessageSearchHit, type MessageSearchPage,
  type ChannelMessage, type QuestionnaireState, type WorkActivityStep } from "@xmatrix/protocol";
import { documentPassageTransform } from "@xmatrix/protocol/page-document";
import { REDACTED_CONTENT_HASH } from "./product-message-command";
import { XMATRIX_SYSTEM_AVATAR_URL, XMATRIX_SYSTEM_LABEL } from "./xmatrix-system-identity";
import {
  decodeRelayV2MessagePayloadBundle,
  prepareRelayV2MessageRecord,
  relayV2MessageRichFieldsFromBundle,
  RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
} from "./relay-v2-message-record";
import { appConnectorMessageSenderSnapshot, getAppConnectorProvider } from "./app-connectors";
import { armAppResultRetention } from "./connectors/result-retention";
import {
  base64UrlDecodeBytes,
  base64UrlEncodeBytes,
  canonicalJson,
} from "./relay-v2-primitives";
import { productMessageSenderPresentation } from "./message-sender-presentation";
import { compactMessageBodyPreview } from "./message-body-preview";
import { canonicalizeAttachmentRefsByList } from "./channel-block-attachment-refs";
import { createPostgresAuthorityDatabase, forgetChannelRouteHint } from "./postgres-authority-fleet";
import { stablePostgresCacheKey } from "./postgres-cache-key";
import {
  postgresRetryAfterSeconds, postgresTransactionConflict, retryablePostgresFailure, TRANSACTION_CONFLICT,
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

/** Hub-stamped metadata key naming the non-author principal who last edited a block collaboratively. */
const LAST_EDITED_BY_METADATA_KEY = "xmatrixLastEditedBy";

/** Reserved `xmatrix*` metadata keys permitted on collaboratively-editable prose blocks. */
const COEDIT_ALLOWED_XMATRIX_METADATA_KEYS = new Set<string>([
  WORK_TARGET_INSTANCE_KEY,
  BROWSER_PAGE_METADATA_KEY,
  LAST_EDITED_BY_METADATA_KEY,
]);

/** Non-`xmatrix*` metadata keys that mark structured non-prose cards/relays. */
const COEDIT_FORBIDDEN_METADATA_KEYS = new Set<string>([
  "crossChannelReply",
  "questionnaire",
  "humanActionCard",
  "nornRequest",
  "workActivity",
]);

function isStreamingBlockMetadata(appMetadata: unknown): boolean {
  if (!appMetadata || typeof appMetadata !== "object" || Array.isArray(appMetadata)) return false;
  const meta = appMetadata as Record<string, unknown>;
  if (meta.xmatrixLiveWork !== undefined || meta.xmatrixStreaming === true) return true;
  const activity = channelActivityOf(meta);
  return activity?.kind === "work" && activity.inProgress === true;
}

function isCollaborativelyEditableBlock(input: {
  messageId: string;
  senderKind: string;
  messageKind: string;
  appMetadata: unknown;
}): boolean {
  if ((input.senderKind !== "user" && input.senderKind !== "agent") ||
      input.messageKind !== "xmatrix.message.text") {
    return false;
  }
  if (input.messageId.startsWith("thread-root:") ||
      input.messageId.startsWith("app:") ||
      isNornAskProgramMessage(input.messageId)) {
    return false;
  }
  if (input.appMetadata && typeof input.appMetadata === "object" && !Array.isArray(input.appMetadata)) {
    for (const key of Object.keys(input.appMetadata as Record<string, unknown>)) {
      if (COEDIT_FORBIDDEN_METADATA_KEYS.has(key)) return false;
      if (/^xmatrix/iu.test(key) && !COEDIT_ALLOWED_XMATRIX_METADATA_KEYS.has(key)) {
        return false;
      }
    }
  }
  return true;
}

function editedByFromMetadata(appMetadata: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  const raw = appMetadata?.[LAST_EDITED_BY_METADATA_KEY];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  return raw as Record<string, unknown>;
}

export function postgresMessageBoundedText(
  value: unknown,
  field: string,
  maximumBytes = 300,
): string {
  const normalized = typeof value === "string" ? value.trim() : "";
  if (!normalized || utf8ByteLength(normalized) > maximumBytes) {
    throw new MessageAuthorityError("invalid_command", 400, `${field} is invalid`);
  }
  return normalized;
}

const bounded = postgresMessageBoundedText;

function record(value: unknown, field: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new MessageAuthorityError("invalid_command", 400, `${field} is invalid`);
  }
  return value as Record<string, unknown>;
}

/** How xMatrix's own messages present their author. */
export const XMATRIX_MESSAGE_SENDER_SNAPSHOT = {
  identityId: `system:${XMATRIX_SYSTEM_AUTHOR_ID}`, kind: "system", userId: "", email: "",
  label: XMATRIX_SYSTEM_LABEL, name: XMATRIX_SYSTEM_LABEL, avatarUrl: XMATRIX_SYSTEM_AVATAR_URL,
};

function principal(value: unknown): MessagePrincipal {
  const input = record(value, "principal");
  const kind = postgresPrincipalKind(input.kind, () => new MessageAuthorityError("invalid_principal", 400, "principal is invalid"));
  const proof = kind === "agent" && input.writeProof ? record(input.writeProof, "writeProof") : undefined;
  return { kind, id: bounded(input.id, "principal.id"), ...(proof ? { writeProof: {
    runId: bounded(proof.runId, "runId"), instanceId: bounded(proof.instanceId, "instanceId"),
    executionKey: bounded(proof.executionKey, "executionKey"),
  } } : {}) };
}

/** An imported author as they appeared where they wrote it; no xMatrix account stands behind them. */
function importedSenderSnapshot(author: NonNullable<AppendMessageCommand["importedAuthor"]>,
  senderId: string): Record<string, unknown> {
  const name = bounded(author.name, "importedAuthor.name");
  return {
    identityId: `user:${senderId}`, kind: "user", userId: senderId, label: name, name,
    email: author.email ?? "",
    ...(author.avatarUrl ? { avatarUrl: author.avatarUrl } : {}),
  };
}

function postgresSenderSnapshot(
  identity: PostgresMessageSenderIdentity,
  runIdentity?: PostgresMessageAgentRunIdentity,
): Record<string, unknown> {
  const identityId = identity.kind === "user" ? `user:${identity.id}` : identity.id;
  if (identity.kind === "user") return {
    identityId, kind: "user", userId: identity.id,
    ...(identity.displayName ? { label: identity.displayName } : {}),
    ...(identity.email ? { email: identity.email } : {}),
    ...(identity.avatarUrl ? { avatarUrl: identity.avatarUrl } : {}),
    catalogVersion: identity.version,
  };
  // A registration's assigned role avatar rides in its identity metadata.
  const avatarUrl = agentAvatarUrlFromMetadata(identity.metadata,
    normalizeAgentPresetRuntime(identity.runtime) ?? identity.runtime);
  const channelInstanceId = runIdentity ? String(runIdentity.channelInstanceId) : undefined;
  const instanceLabel = channelInstanceId ? `${identity.name}:${channelInstanceId}` : undefined;
  const presentation = agentSenderPresentation(runIdentity?.presentation);
  const statusChips = Array.isArray(presentation.statusChips) ? presentation.statusChips : [];
  return {
    /* The Instance row this append already read carries the header's tags, so
       the send-time snapshot is fixed by the same transaction that authorized
       the message. The caller's overlay is merged under this one, so the row
       wins key by key and a caller only fills what the row does not carry --
       an Instance whose first message outruns its first presentation write
       still stamps a header. */
    ...presentation,
    // The whole persisted chip array wins over a live overlay. Stamp the
    // admitted repository here so a stale array cannot erase it at commit.
    ...(runIdentity?.repository ? { statusChips: [
      { id: "repo", label: "Repository", value: runIdentity.repository },
      ...statusChips.filter(chip => typeof chip?.id === "string" && chip.id.toLowerCase() !== "repo"),
    ] } : {}),
    identityId, kind: "agent", agentId: identity.id, label: instanceLabel ?? identity.name,
    name: identity.name, agentName: identity.name, runtime: identity.runtime,
    userId: identity.ownerUserId,
    ...(runIdentity ? { registration: runIdentity.registration } : {}),
    ...(runIdentity ? {
      instanceId: runIdentity.instanceId,
      channelInstanceId,
      instanceLabel,
    } : {}),
    ...(runIdentity?.origin ? {
      originChannelId: runIdentity.origin.channelId,
      ...(runIdentity.origin.messageId ? { originMessageId: runIdentity.origin.messageId } : {}),
    } : {}),
    ...(identity.ownerEmail ? { email: identity.ownerEmail } : {}),
    ...(avatarUrl ? { avatarUrl } : {}),
    profileVersion: identity.version,
  };
}

/** A link's origin is stamped from the Run's own records; a caller-built
 *  snapshot can never claim one. */
function withoutCallerOrigin(snapshot: Record<string, unknown>): Record<string, unknown> {
  const { originChannelId: _channel, originMessageId: _message, ...rest } = snapshot;
  return rest;
}

function agentSenderPresentation(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const input = value as Record<string, unknown>;
  const picked = Object.fromEntries(
    ["goal", "gitBranch", "model", "effort", "statusChips"]
      .filter((key) => Object.prototype.hasOwnProperty.call(input, key))
      .map((key) => [key, input[key]]),
  );
  // The Instance row retains its model catalog across compact hibernation.
  // Resolve the model tag against that catalog so a post-hibernation model
  // switch without a catalog frame still stamps the display name.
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

function database(env: Env): AuthorityDatabase {
  const connectionString = env.RELAY_POSTGRES?.connectionString;
  const shardId = env.RELAY_POSTGRES_SHARD_ID?.trim();
  if (!connectionString || !shardId) {
    throw new Error("PostgreSQL message authority bindings are unavailable");
  }
  return createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-hub-message-authority",
    connectTimeoutMs: POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS,
    statementTimeoutMs: 5_000,
    transactionTimeoutMs: 10_000,
    lockTimeoutMs: 2_000,
  });
}

export function openPostgresMessageRequestScope(
  env: Env,
  dependencies: { database?: AuthorityDatabase } = {},
): PostgresRequestScope {
  const recoveryDatabase = dependencies.database ?? database(env);
  const requestDatabase = recoveryDatabase.openSession();
  const isolateCacheKey = !dependencies.database
    ? stablePostgresCacheKey(env.RELAY_POSTGRES, env.RELAY_POSTGRES_SHARD_ID)
    : undefined;
  return {
    database: requestDatabase,
    recoveryDatabase,
    requestScoped: true,
    ...(isolateCacheKey ? { isolateCacheKey } : {}),
    close: () => requestDatabase.close(),
  };
}

export async function withPostgresMessageRequestScope<T>(
  env: Env,
  operation: (scope: PostgresRequestScope) => Promise<T>,
): Promise<T> {
  const scope = openPostgresMessageRequestScope(env);
  try {
    return await operation(scope);
  } finally {
    await scope.close();
  }
}

function configuredShardId(env: Env): string {
  const shardId = env.RELAY_POSTGRES_SHARD_ID?.trim();
  if (!shardId) throw new Error("PostgreSQL message shard identity is unavailable");
  return shardId;
}

function postgresPreparedMessage(
  prepared: Awaited<ReturnType<typeof prepareRelayV2MessageRecord>>,
) {
  // Derive the document and its preview from the same stored payload.
  // Imported prose and transcripts deliberately have an empty attentionBody.
  const bundle = decodeRelayV2MessagePayloadBundle(prepared.payloadBundleBytes);
  return {
    document: { body: bundle.body, metadata: relayV2MessageRichFieldsFromBundle(bundle).appMetadata },
    preview: { bodyPreview: compactMessageBodyPreview(bundle.body), senderSnapshot: bundle.senderSnapshot },
    codecId: prepared.codecId,
    payloadSchemaVersion: prepared.payloadSchemaVersion,
    fieldPresenceBase64: base64UrlEncodeBytes(prepared.fieldPresenceBytes),
    payloadBundleBase64: base64UrlEncodeBytes(prepared.payloadBundleBytes),
    bodyHash: prepared.bodyHash,
    senderSnapshotDigest: prepared.senderSnapshotDigest,
    recordDigest: prepared.recordDigest,
    recordEncodedBytes: prepared.recordEncodedBytes,
  };
}

async function postgresMessageContext(
  env: Env,
  channelIdValue: string,
  requestId: string,
  authorityDatabase = database(env),
  requestScoped = false,
  knownSpaceId?: string,
) {
  const channelId = bounded(channelIdValue, "channelId");
  const spaceId = knownSpaceId
    ? bounded(knownSpaceId, "spaceId")
    : await new PostgresSpaceControlRepository(
      authorityDatabase, configuredShardId(env),
    ).resolveChannelSpaceId({ requestId, channelId });
  return {
    authorityDatabase,
    channelId,
    spaceId,
    messages: new PostgresMessageRepository(authorityDatabase, requestScoped),
  };
}

async function postgresMessageCommandContext(
  env: Env,
  channelIdValue: string,
  input: Record<string, unknown>,
  operation: string,
  authorityDatabase: AuthorityDatabase,
  requestScoped = false,
  knownSpaceId?: string,
) {
  const commandId = bounded(input.commandId, "commandId");
  const actor = principal(input.principal);
  const requestId = `${operation}:${commandId}`.slice(0, 200);
  return {
    commandId,
    actor,
    requestId,
    ...await postgresMessageContext(
      env, channelIdValue, requestId, authorityDatabase, requestScoped, knownSpaceId,
    ),
  };
}

async function postgresMessageCommandContextFromDependencies(
  env: Env,
  channelId: string,
  input: Record<string, unknown>,
  operation: string,
  dependencies: PostgresMessageDependencies,
  knownSpaceId?: string,
) {
  return postgresMessageCommandContext(
    env, channelId, input, operation, dependencies.database ?? database(env),
    dependencies.requestScoped === true, knownSpaceId,
  );
}

async function postgresMessageCommandContextFromInput(
  env: Env,
  input: Record<string, unknown>,
  operation: string,
  dependencies: PostgresMessageDependencies,
) {
  return postgresMessageCommandContextFromDependencies(
    env, String(input.channelId || ""), input, operation, dependencies,
  );
}

async function postgresMessageQueryContext(
  env: Env,
  input: { channelId: string; principal: AuthorityPrincipal },
  operation: string,
  authorityDatabase: AuthorityDatabase,
  requestScoped = false,
) {
  const actor = principal(input.principal);
  const requestId = `${operation}:${crypto.randomUUID()}`;
  return {
    actor,
    requestId,
    ...await postgresMessageContext(
      env, input.channelId, requestId, authorityDatabase, requestScoped,
    ),
  };
}

async function postgresMessageQueryContextFromDependencies(
  env: Env,
  input: PostgresMessageQueryInput,
  operation: string,
  dependencies: PostgresMessageDependencies,
) {
  return postgresMessageQueryContext(
    env, input, operation, dependencies.database ?? database(env),
    dependencies.requestScoped === true,
  );
}

/**
 * A message operation's failure as its status and public body. HTTP routes
 * answer it as a Response; runtime sockets carry it as a classified failure.
 */
export function postgresMessageFailure(error: unknown): {
  status: number;
  body: { error: string; code: string; retryable: boolean };
  /** A transient outage or lost conflict, answered as a retryable 503 with `Retry-After`, rather than a decided rejection. */
  outage: boolean;
  /**
   * This classification already reported the failure, with its database
   * evidence, under `diagnosticId` when it has one. A boundary that carries
   * it on (a runtime socket) must not report it a second time (XMATRIX-HUB-CH).
   */
  reported: boolean;
  diagnosticId?: string;
  /** Static authority-fence label for internal runtime logs; never sent in HTTP bodies. */
  reason?: string;
} {
  // Every message operation first resolves its Channel through Space control,
  // which answers an unknown Channel with a 404 of its own. That is the
  // caller's fact to see, not a failed request; a Space moving shards is a
  // retryable 503 of its own.
  if (error instanceof MessageAuthorityError || error instanceof ContentControlError ||
      (error instanceof SpaceControlError && (error.status < 500 || error.retryable))) {
    return {
      status: error.status,
      body: {
        error: error.message,
        code: error.code,
        retryable: error.retryable,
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
  return outage
    ? { status: 503, outage, reported: true, diagnosticId, body: { error: "PostgreSQL message authority is unavailable",
      code: "postgres_message_authority_unavailable", retryable: true } }
    : { status: 500, outage, reported: true, diagnosticId, body: { error: "PostgreSQL message request failed",
      code: "postgres_message_authority_internal_error", retryable: false } };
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
    spaceId?: string;
    agentSendFingerprint?: string;
    dingtalkEffect?: DingTalkEffectAuthority;
    importedHistory?: boolean;
  } = {},
): Promise<Record<string, unknown>> {
  const channelId = bounded(channelIdValue, "channelId");
  const command = commandValue as unknown as AppendMessageCommand & {
    sealedAttachments?: Record<string, unknown>[];
  };
  const commandId = bounded(command.commandId, "commandId");
  const messageId = bounded(command.messageId, "messageId");
  const actor = principal(command.principal);
  if (isQuestionnaireAnswerMetadata(command.residual?.appMetadata)) {
    throw new MessageAuthorityError("invalid_command", 400, "Answer the questionnaire on its card");
  }
  if (AGENT_INSTRUCTION_MESSAGE_KINDS.some(kind => kind === command.messageKind) ||
      command.messageKind === COLLABORATOR_INSTRUCTION_MESSAGE_KIND ||
      messageId.startsWith(AGENT_INBOX_INSTRUCTIONS.idPrefix) || isNornAskProgramMessage(messageId) ||
      extractAgentInboxWakeSpec({ metadata: plainRecord(command.residual?.appMetadata) })) {
    throw new MessageAuthorityError("invalid_command", 400, "Runtime instructions belong in the Agent Inbox");
  }
  const appAuthorId = command.appAuthorId === undefined
    ? undefined
    : bounded(command.appAuthorId, "appAuthorId");
  if (appAuthorId && (!getAppConnectorProvider(appAuthorId) || command.agentRunProof ||
      command.senderId !== undefined || command.threadRootCopyAuthorKind)) {
    throw new MessageAuthorityError("invalid_command", 400, "App message author is invalid");
  }
  const xmatrixAuthor = command.xmatrixAuthor === true;
  if (xmatrixAuthor && (appAuthorId || command.agentRunProof || command.senderId !== undefined ||
      command.threadRootCopyAuthorKind || actor.kind !== "user")) {
    throw new MessageAuthorityError("invalid_command", 400, "xMatrix message author is invalid");
  }
  const imported = command.importedAuthor;
  if (imported && (appAuthorId || xmatrixAuthor || command.agentRunProof || command.senderId !== undefined ||
      command.threadRootCopyAuthorKind || actor.kind !== "user")) {
    throw new MessageAuthorityError("invalid_command", 400, "Imported message author is invalid");
  }
  if (appAuthorId && !hasValidAppMessagePresentation(command.residual?.appMetadata)) {
    throw new MessageAuthorityError(
      "invalid_app_message_presentation",
      400,
      "App-authored messages must declare a structured presentation (xmatrixEventCard, fact block, private receipt, or system_fact)",
    );
  }
  // App, xMatrix and imported messages present their own author; principal still authorizes them.
  const presentedAuthor = appAuthorId ? { kind: "app" as const, id: appAuthorId }
    : xmatrixAuthor ? { kind: "system" as const, id: XMATRIX_SYSTEM_AUTHOR_ID }
    : imported ? { kind: "user" as const, id: bounded(`${imported.source}:${imported.id}`, "importedAuthor.id") }
    : undefined;
  const senderKind: AppendPostgresMessage["senderKind"] = presentedAuthor?.kind ?? command.threadRootCopyAuthorKind ?? actor.kind;
  const senderId = presentedAuthor?.id ?? bounded(command.senderId ?? actor.id, "senderId");
  // An activity entry is one by its provenance, whoever writes it: its kind keeps it out of unread and summons.
  const messageKind = bounded(activityMessageKind(command.messageKind, command.residual?.appMetadata)
    ?? "xmatrix.message.text", "messageKind");
  const sentAt = command.sentAt ? new Date(command.sentAt).toISOString() : new Date().toISOString();
  if (!Number.isFinite(Date.parse(sentAt)) || typeof command.body !== "string") {
    throw new MessageAuthorityError("invalid_command", 400, "message payload is invalid");
  }
  // Single persistence boundary admission gate: retired imperative control commands
  // are rejected before any DB write across HTTP, Runtime WS, and internal callers.
  const isSystemFactNotice =
    Boolean(presentedAuthor) ||
    dependencies.importedHistory === true ||
    messageKind !== "xmatrix.message.text" ||
    Boolean(
      command.residual &&
      typeof command.residual === "object" &&
      !Array.isArray(command.residual) &&
      command.residual.appMetadata &&
      typeof command.residual.appMetadata === "object" &&
      !Array.isArray(command.residual.appMetadata) &&
      (command.residual.appMetadata as Record<string, unknown>).xmatrixSystemNotice === true,
    );
  const appendAdmission = evaluateMessageAdmission(command.body, { isSystemFactNotice });
  if (appendAdmission.rejectRetiredControl) {
    throw new MessageAuthorityError(
      CHANNEL_CONTROL_CONTRACT.singleMessageWriteBoundary.rejectionCode,
      400,
      appendAdmission.notice ?? "Imperative agent control commands are retired",
      false,
      appendAdmission.retiredControl,
    );
  }
  const startedAt = performance.now();
  const durations: MessageCoordinationDurations = {
    routeMs: 0, prepareMs: 0, reserveMs: 0, encodeMs: 0,
    appendMs: 0, confirmMs: 0, totalMs: 0,
  };
  let observedSpaceId: string | undefined;
  try {
    const runProof = command.agentRunProof ? {
      runId: command.agentRunProof.runId,
      executionKey: command.agentRunProof.executionKey,
      instanceId: command.agentRunProof.instanceId,
    } : undefined;
    let phaseStartedAt = performance.now();
    const authorityDatabase = dependencies.database ?? database(env);
    const spaceId = dependencies.spaceId
      ? bounded(dependencies.spaceId, "spaceId")
      : await new PostgresSpaceControlRepository(
          authorityDatabase, configuredShardId(env),
        ).resolveChannelSpaceId({
          requestId: `message-space:${commandId}`.slice(0, 200), channelId,
        });
    observedSpaceId = spaceId;
    durations.routeMs = performance.now() - phaseStartedAt;
    const messages = new PostgresMessageRepository(
      authorityDatabase,
      dependencies.requestScoped === true,
    );
    const rawResidual = command.residual;
    const rawAppMetadata = rawResidual && typeof rawResidual === "object" && !Array.isArray(rawResidual) &&
      rawResidual.appMetadata && typeof rawResidual.appMetadata === "object" && !Array.isArray(rawResidual.appMetadata)
      ? rawResidual.appMetadata as Record<string, unknown>
      : undefined;
    const sanitizedAppMetadata = stripCallerWorkTargetMetadata(rawAppMetadata);
    const replyToMessageId = typeof rawResidual?.replyToMessageId === "string"
      ? rawResidual.replyToMessageId : undefined;
    const resolveWorkTarget = !presentedAuthor && !command.threadRootCopyAuthorKind &&
      shouldResolveDefaultWorkTarget({
        body: command.body,
        messageId,
        messageKind,
        senderKind,
        metadata: sanitizedAppMetadata,
      });
    phaseStartedAt = performance.now();
    const preparedContext = await messages.prepareAppend({
      requestId: `message-prepare:${commandId}`.slice(0, 200),
      spaceId,
      channelId,
      principal: actor,
      ...(presentedAuthor ? {} : {
        senderPrincipal: {
          kind: senderKind as "user" | "agent",
          id: senderId,
        },
      }),
      runProof,
      ...(resolveWorkTarget ? {
        workTarget: {
          body: command.body,
          senderKind: senderKind as "user" | "agent",
          ...(runProof?.instanceId
            ? { senderInstanceId: runProof.instanceId }
            : senderKind === "agent" ? { senderInstanceId: senderId } : {}),
          ...(replyToMessageId ? { replyToMessageId } : {}),
        },
      } : {}),
      ...(dependencies.placement ? { placement: dependencies.placement } : {}),
    });
    const resolvedWorkTarget = preparedContext.workTarget && preparedContext.workTarget.mode !== "bypass"
      ? preparedContext.workTarget : undefined;
    const effectiveAppMetadata = resolvedWorkTarget
      ? {
          ...sanitizedAppMetadata,
          [WORK_TARGET_INSTANCE_KEY]: workTargetMetadataValue(resolvedWorkTarget),
        }
      : sanitizedAppMetadata;
    // A transcript is quoted speech. Only a delegated request carries launch and mention intent.
    const transcript = effectiveAppMetadata?.xmatrixProvenance === "system_fact" && voiceBlockOf(effectiveAppMetadata);
    const silent = imported || transcript || messageKind === CHANNEL_ACTIVITY_MESSAGE_KIND ||
      (messageKind === CHANNEL_QUIET_MESSAGE_KIND && !voiceHandoffOf(effectiveAppMetadata));
    const persistedAfterMessageId =
      typeof command.afterMessageId === "string" && command.afterMessageId.trim().length > 0
        ? command.afterMessageId.trim()
        : undefined;
    const effectiveResidual = (() => {
      if (rawResidual === undefined && !resolvedWorkTarget && !persistedAfterMessageId) return undefined;
      const base = rawResidual ? { ...rawResidual } : {};
      if (
        persistedAfterMessageId &&
        !(typeof base.afterMessageId === "string" && base.afterMessageId.trim().length > 0)
      ) {
        base.afterMessageId = persistedAfterMessageId;
      }
      if (effectiveAppMetadata && Object.keys(effectiveAppMetadata).length > 0) {
        base.appMetadata = effectiveAppMetadata;
      } else {
        delete base.appMetadata;
      }
      return Object.keys(base).length > 0 ? base : undefined;
    })();
    durations.prepareMs = performance.now() - phaseStartedAt;
    phaseStartedAt = performance.now();
    const canonicalSenderSnapshot = presentedAuthor
      ? undefined
      : postgresSenderSnapshot(preparedContext.senderIdentity!, preparedContext.agentRunIdentity);
    const senderSnapshot = appAuthorId
      ? appConnectorMessageSenderSnapshot(appAuthorId)
      : xmatrixAuthor ? XMATRIX_MESSAGE_SENDER_SNAPSHOT
      : imported ? importedSenderSnapshot(imported, senderId)
      : runProof
      ? {
          ...agentSenderPresentation(command.senderSnapshot),
          ...canonicalSenderSnapshot,
        }
      : command.senderSnapshot === undefined
      ? canonicalSenderSnapshot!
      : withoutCallerOrigin(record(command.senderSnapshot, "senderSnapshot"));
    const reservation = await messages.reserveAppendSequence({
      requestId: `message-reserve:${commandId}`.slice(0, 200),
      spaceId,
      channelId,
      commandId,
      observedPostgresHead: preparedContext.sequence,
      ...(dependencies.placement ? { placement: dependencies.placement } : {}),
    });
    durations.reserveMs = performance.now() - phaseStartedAt;
    phaseStartedAt = performance.now();
    const prepared = await prepareRelayV2MessageRecord({
      messageId,
      channelId,
      timelineSequence: reservation.sequence,
      senderKind,
      senderId,
      messageKind,
      payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
      entityVersion: 1,
      sentAt,
      body: command.body,
      senderSnapshot,
      ...(effectiveResidual !== undefined
        ? { residual: effectiveResidual }
        : {}),
    });
    // How far the sender had read is a precondition, not the message: a
    // retry that has read further since is still the same append.
    const {
      sealedAttachments: _sealedAttachments,
      resolvedAttentionTargets: _resolvedAttentionTargets,
      readThroughSequence: _readThroughSequence,
      ...digestCommand
    } = command;
    const requestDigest = await sha256Hex(canonicalJson(JSON.parse(JSON.stringify(
      command.agentRunProof ? { ...digestCommand, senderSnapshot: undefined } : digestCommand,
    ))));
    durations.encodeMs = performance.now() - phaseStartedAt;
    const appendInput = {
      requestId: `message-append:${commandId}`.slice(0, 200),
      commandId,
      spaceId,
      channelId,
      messageId,
      sequence: reservation.sequence,
      principal: actor,
      senderKind,
      senderId,
      messageKind,
      sentAt,
      requestDigest,
      prepared: postgresPreparedMessage(prepared),
      agentSendFingerprint: dependencies.agentSendFingerprint,
      finalReplyExecutionId: command.finalReplyExecutionId,
      finalReplyVoiceAction: command.finalReplyVoiceAction,
      senderSnapshot,
      // An activity entry carries the Agent's own step titles, and imported
      // history replays what was said elsewhere: neither mentions nor commands.
      attentionBody: silent ? "" : command.body,
      certifyMessageAsk: !silent,
      ...(command.awaitsResponse === true ? { awaitsResponse: true } : {}),
      ...(command.launch === true ? { launch: true } : {}),
      ...(command.waitsOnUserIds?.length ? { waitsOnUserIds: command.waitsOnUserIds } : {}),
      invocationSelections: command.invocationSelections,
      runProof,
      attachments: command.sealedAttachments,
      attachmentOwnerUserId: command.sealedAttachments?.length
        ? bounded(
            command.authorityRootUserId ??
              (typeof senderSnapshot.userId === "string" ? senderSnapshot.userId : ""),
            "attachmentOwnerUserId",
          )
        : undefined,
      replyToMessageId: typeof command.residual?.replyToMessageId === "string"
        ? command.residual.replyToMessageId : undefined,
      ...(typeof command.afterMessageId === "string" ? { afterMessageId: command.afterMessageId } : {}),
      ...(typeof command.underMessageId === "string" ? { underMessageId: command.underMessageId } : {}),
      // The operator's own admin Space is not charged Agent credits.
      creditsWaived: spaceId === platformAdminSpaceId(env),
      ...(dependencies.placement ? { placement: dependencies.placement } : {}),
    };
    let result: Record<string, unknown>;
    phaseStartedAt = performance.now();
    try {
      result = await messages.append(appendInput,dependencies.dingtalkEffect);
    } catch (error) {
      if (!(error instanceof DatabaseCommitUnknownError)) throw error;
      const recovery = new PostgresMessageRepository(
        dependencies.recoveryDatabase ?? authorityDatabase,
      );
      result = await recovery.reconcileAppend({
        requestId: `message-reconcile:${commandId}`.slice(0, 200),
        commandId,
        requestDigest,
        spaceId,
      },dependencies.dingtalkEffect ? { authority: dependencies.dingtalkEffect,bodyHash: appendInput.prepared.bodyHash } : undefined) ?? await recovery.append({
        ...appendInput,
        requestId: `message-retry:${commandId}`.slice(0, 200),
      },dependencies.dingtalkEffect);
    }
    durations.appendMs = performance.now() - phaseStartedAt;
    if (result.billingNotice && typeof result.billingNotice === "object") {
      // Posted by the person this write answers to: the sender, or the Agent Run's owner.
      const noticeUserId = actor.kind === "user" ? actor.id
        : preparedContext.agentRunIdentity?.registration.ownerUserId;
      result = { ...result, billingNotice: noticeUserId
        ? { ...result.billingNotice as Record<string, unknown>, userId: noticeUserId } : undefined };
    }
    durations.confirmMs = 0;
    durations.totalMs = performance.now() - startedAt;
    recordMessageCoordination({ env, outcome: "ok", durations });
    logSlowMessageCoordination({
      outcome: "ok", commandId, spaceId, channelId, durations,
    });
    const appendResult = resolvedWorkTarget ? { ...result, workTarget: resolvedWorkTarget } : result;
    const appendMessageRecord: Record<string, unknown> = {
      messageId: appendResult.messageId ?? messageId,
      channelId,
      body: typeof command.body === "string" ? command.body : "",
      attachments: Array.isArray(appendResult.attachments) ? appendResult.attachments : [],
    };
    await hydrateInlineChannelMediaAttachments(messages, {
      requestId: appendInput.requestId,
      spaceId,
      channelId,
      ...(dependencies.placement ? { placement: dependencies.placement } : {}),
      messages: [appendMessageRecord],
    });
    if (Array.isArray(appendMessageRecord.attachments) && appendMessageRecord.attachments.length > 0) {
      return { ...appendResult, attachments: appendMessageRecord.attachments };
    }
    return appendResult;
  } catch (error) {
    durations.totalMs = performance.now() - startedAt;
    const errorCode = error instanceof MessageAuthorityError
      ? error.code
      : error instanceof Error ? error.name : "unknown";
    recordMessageCoordination({ env, outcome: "error", errorCode, durations });
    logSlowMessageCoordination({
      outcome: "error", commandId, spaceId: observedSpaceId, channelId, errorCode, durations,
    });
    throw error;
  }
}

const MAX_ISOLATE_CACHE_BUCKETS = 16;
const channelRouteHintsByDirectory = new Map<string, SettledCache<string, PostgresMessagePlacement>>();

function directoryChannelRouteHints(env: Env): SettledCache<string, PostgresMessagePlacement> | null {
  const key = stablePostgresCacheKey(env.RELAY_POSTGRES, env.RELAY_POSTGRES_SHARD_ID);
  if (!key) return null;
  let cache = channelRouteHintsByDirectory.get(key);
  if (!cache) {
    if (channelRouteHintsByDirectory.size >= MAX_ISOLATE_CACHE_BUCKETS) {
      channelRouteHintsByDirectory.clear();
    }
    cache = new SettledCache(CHANNEL_SPACE_HINT_MAX_ENTRIES);
    channelRouteHintsByDirectory.set(key, cache);
  }
  return cache;
}

export async function postgresMessageRoute(
  env: Env,
  channelId: string,
  requestId: string,
  dependencies: { database?: AuthorityDatabase; fresh?: boolean } = {},
): Promise<PostgresMessagePlacement> {
  const authorityDatabase = dependencies.database ?? database(env);
  const route = await new PostgresSpaceControlRepository(
    authorityDatabase, configuredShardId(env),
  ).resolveChannelSpaceRoute({ requestId, channelId, ...(dependencies.fresh ? { fresh: true } : {}) });
  const placement: PostgresMessagePlacement = {
    spaceId: route.spaceId,
    shardId: route.shardId,
    placementEpoch: route.placementEpoch,
  };
  if (!dependencies.database) {
    directoryChannelRouteHints(env)?.set(channelId, placement, Date.now() + CHANNEL_SPACE_HINT_TTL_MS);
  }
  return placement;
}

/**
 * Isolate-cached Channel route lookup for hot paths whose shard transaction
 * independently enforces placement fencing. Callers should call
 * `evictCachedMessageRoute` and fall back to `postgresMessageRoute` on miss or
 * placement failure.
 */
export async function postgresCachedMessageRoute(
  env: Env,
  channelId: string,
  requestId: string,
  dependencies: { database?: AuthorityDatabase } = {},
): Promise<{ placement: PostgresMessagePlacement; fromCache: boolean }> {
  const hints = !dependencies.database ? directoryChannelRouteHints(env) : null;
  const cached = hints?.get(channelId);
  if (cached) return { placement: cached, fromCache: true };
  const placement = await postgresMessageRoute(env, channelId, requestId, dependencies);
  return { placement, fromCache: false };
}

/** A failed checkout or an uncertain commit says nothing about where the Channel lives. */
export function staleChannelRoute(error: unknown): boolean {
  if (error instanceof DatabasePlacementStaleError) return true;
  const failure = error as { status?: unknown; code?: unknown } | null;
  return failure?.status === 404 || failure?.code === "space_placement_unavailable";
}

export function evictCachedMessageRoute(
  env: Env,
  channelId: string,
  authorityDatabase?: AuthorityDatabase,
): void {
  directoryChannelRouteHints(env)?.delete(channelId);
  authorityDatabase?.placementHints?.forgetChannelRoute(channelId);
  forgetChannelRouteHint(env, channelId);
}

export async function postgresMessageReceipt(
  env: Env,
  input: PostgresMessageQueryInput & { messageId: string; expectedBodyHash?: string;
    runProof?: AppendPostgresMessage["runProof"] },
  dependencies: PostgresMessageDependencies = {},
) {
  const context = await postgresMessageQueryContextFromDependencies(env, input, "http-append-receipt", dependencies);
  return context.messages.httpAppendReceipt({ requestId: context.requestId, spaceId: context.spaceId,
    channelId: context.channelId, principal: context.actor, messageId: input.messageId,
    runProof: input.runProof, expectedBodyHash: input.expectedBodyHash });
}

/** Whether this exact message identity was written, including a later tombstone. */
export async function postgresMessageExists(
  env: Env,
  input: PostgresMessageQueryInput & { messageId: string },
  dependencies: PostgresMessageDependencies = {},
): Promise<boolean> {
  const context = await postgresMessageQueryContextFromDependencies(env, input, "message-exists", dependencies);
  return context.messages.exists({ requestId: context.requestId, spaceId: context.spaceId,
    channelId: context.channelId, messageId: input.messageId, principal: context.actor });
}

type PostgresMessageHistoryInput = {
  documentEndpoints?: readonly [string, string];
  messageId?: string;
  channelId: string;
  before?: string;
  beforeSequence?: number;
  afterSequence?: number;
  order?: "sequence" | "position";
  beforePosition?: string;
  beforeMessageId?: string;
  afterPosition?: string;
  afterMessageId?: string;
  limit?: number;
  expandFoldedTo?: number;
  senderKind?: "user" | "agent" | "app";
  principal: AuthorityPrincipal;
};

const CHANNEL_SPACE_HINT_TTL_MS = 5 * 60_000;
const CHANNEL_SPACE_HINT_MAX_ENTRIES = 2_048;
type CachedChannelSpacePlacement = {
  spaceId: string;
  placement: SpacePlacement;
};
const channelSpaceHintsByDatabase = new WeakMap<object, SettledCache<string, CachedChannelSpacePlacement>>();
const channelSpaceHintsByDirectory = new Map<string, SettledCache<string, CachedChannelSpacePlacement>>();

function channelSpaceHints(
  env: Env,
  dependencies: PostgresMessageDependencies,
  db: object,
): SettledCache<string, CachedChannelSpacePlacement> {
  const connectionKey = dependencies.isolateCacheKey
    ?? (!dependencies.database ? stablePostgresCacheKey(env.RELAY_POSTGRES, env.RELAY_POSTGRES_SHARD_ID) : undefined);
  if (connectionKey) {
    let cache = channelSpaceHintsByDirectory.get(connectionKey);
    if (!cache) {
      if (channelSpaceHintsByDirectory.size >= MAX_ISOLATE_CACHE_BUCKETS) {
        channelSpaceHintsByDirectory.clear();
      }
      cache = new SettledCache(CHANNEL_SPACE_HINT_MAX_ENTRIES);
      channelSpaceHintsByDirectory.set(connectionKey, cache);
    }
    return cache;
  }
  let cache = channelSpaceHintsByDatabase.get(db);
  if (!cache) {
    cache = new SettledCache(CHANNEL_SPACE_HINT_MAX_ENTRIES);
    channelSpaceHintsByDatabase.set(db, cache);
  }
  return cache;
}

async function runChannelReadWithCachedRoute<T>(
  env: Env,
  input: { channelId: string; principal: AuthorityPrincipal },
  operationPrefix: string,
  dependencies: PostgresMessageDependencies,
  run: (ctx: {
    authorityDatabase: AuthorityDatabase;
    repository: PostgresMessageRepository;
    requestId: string;
    channelId: string;
    actor: MessagePrincipal;
    route: CachedChannelSpacePlacement;
  }) => Promise<T>,
): Promise<{ channelId: string; value: T }> {
  const actor = principal(input.principal);
  const requestId = `${operationPrefix}:${crypto.randomUUID()}`;
  const channelId = bounded(input.channelId, "channelId");
  const authorityDatabase = dependencies.database ?? database(env);
  const repository = new PostgresMessageRepository(
    authorityDatabase, dependencies.requestScoped === true,
  );
  const hints = channelSpaceHints(env, dependencies, authorityDatabase);
  const freshHint = hints.get(channelId);
  const resolveRoute = async (fresh = false): Promise<CachedChannelSpacePlacement> => {
    const resolved = await new PostgresSpaceControlRepository(
      authorityDatabase, configuredShardId(env),
    ).resolveChannelSpacePlacement({ requestId, channelId, ...(fresh ? { fresh: true } : {}) });
    hints.set(
      channelId,
      { spaceId: resolved.spaceId, placement: resolved.placement },
      Date.now() + CHANNEL_SPACE_HINT_TTL_MS,
    );
    return resolved;
  };
  const execute = (route: CachedChannelSpacePlacement) =>
    run({ authorityDatabase, repository, requestId, channelId, actor, route });
  if (!freshHint) return { channelId, value: await execute(await resolveRoute()) };
  try {
    return { channelId, value: await execute(freshHint) };
  } catch (error) {
    // A Channel transfer or placement migration invalidates the cached route;
    // evict and fall back to an authoritative directory read once.
    if (!staleChannelRoute(error)) throw error;
    hints.delete(channelId);
    authorityDatabase.placementHints?.forgetChannelRoute(channelId);
    return { channelId, value: await execute(await resolveRoute(true)) };
  }
}

export async function postgresMessageHistory(
  env: Env,
  input: PostgresMessageHistoryInput,
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const forward = input.afterSequence !== undefined || input.afterPosition !== undefined;
  const requestedLimit = input.limit ?? 50;
  if (
    input.expandFoldedTo !== undefined
    && (!Number.isSafeInteger(input.expandFoldedTo)
      || input.expandFoldedTo < 1
      || input.expandFoldedTo > MAX_FOLD_EXPANDED_HISTORY_LIMIT)
  ) {
    throw new MessageAuthorityError("invalid_request", 400, "History fold scan limit is invalid");
  }
  const expandCap = !forward && input.order === "position" && input.expandFoldedTo !== undefined
    ? Math.min(MAX_FOLD_EXPANDED_HISTORY_LIMIT, Math.max(requestedLimit, input.expandFoldedTo))
    : requestedLimit;
  // The Channel's route and its Space placement are non-authoritative routing
  // hints cached per isolate database; the history read itself still takes the
  // placement fence and checks the reader's membership/grants in PostgreSQL.
  // Phase 1 always reads exact `limit` rows (zero overhead on ordinary prose
  // Channels). Only when decoded messages fold to fewer than `limit` visible
  // blocks does Phase 2 scan older rows in the same session.
  const { channelId, value: loaded } = await runChannelReadWithCachedRoute(
    env,
    input,
    "message-history",
    dependencies,
    async ({ repository, requestId, channelId: scopedChannelId, actor, route }) => {
      const initial = await repository.history({
        requestId, spaceId: route.spaceId, channelId: scopedChannelId, principal: actor, resolvedPlacement: route.placement,
        messageId: input.messageId,
        before: input.before,
        documentEndpoints: input.documentEndpoints,
        beforeSequence: input.beforeSequence,
        afterSequence: input.afterSequence,
        order: input.order,
        beforePosition: input.beforePosition,
        beforeMessageId: input.beforeMessageId,
        afterPosition: input.afterPosition,
        afterMessageId: input.afterMessageId,
        limit: input.limit,
        ...(expandCap > requestedLimit ? { expandFoldedTo: expandCap } : {}),
        authorKind: input.senderKind,
      });
      const finishHistory = async <T extends { hasMore: boolean }>(
        result: T,
        candidates: Record<string, unknown>[],
        hasMore: boolean,
      ) => {
        await hydrateInlineChannelMediaAttachments(repository, {
          requestId,
          spaceId: route.spaceId,
          channelId: scopedChannelId,
          placement: route.placement,
          messages: candidates,
        });
        return { result, candidates, hasMore };
      };
      const initialDecoded = initial.messages.map(postgresProductMessage);
      if (expandCap <= requestedLimit || initialDecoded.length === 0) {
        return finishHistory(initial, initialDecoded, initial.hasMore);
      }
      if (initial.foldExpanded) {
        const expanded = selectFoldAwareHistoryWindow(
          initialDecoded as readonly FoldableHistoryMessageLike[],
          {
            targetVisibleBlocks: requestedLimit,
            minRawRows: requestedLimit,
            maxRawRows: expandCap,
            absorbSmallHeadToStart: !initial.hasMore,
          },
        );
        return finishHistory(
          initial,
          expanded.messages as Record<string, unknown>[],
          initial.hasMore || expanded.hasMoreFromScan,
        );
      }
      if (!initial.hasMore) {
        return finishHistory(initial, initialDecoded, initial.hasMore);
      }
      const initialFold = selectFoldAwareHistoryWindow(
        initialDecoded as readonly FoldableHistoryMessageLike[],
        { targetVisibleBlocks: requestedLimit, minRawRows: requestedLimit, maxRawRows: expandCap },
      );
      if (initialFold.visibleBlocks >= requestedLimit) {
        return finishHistory(initial, initialDecoded, initial.hasMore);
      }
      // Fallback when a row folded without matching the SQL fold probe:
      // re-read from the original request boundary so the expanded page and its
      // version metadata come from one atomic PostgreSQL snapshot.
      const expandedPage = await repository.history({
        requestId: `${requestId}:fold`,
        spaceId: route.spaceId,
        channelId: scopedChannelId,
        principal: actor,
        resolvedPlacement: route.placement,
        messageId: input.messageId,
        before: input.before,
        beforeSequence: input.beforeSequence,
        documentEndpoints: input.documentEndpoints,
        order: "position",
        beforePosition: input.beforePosition,
        beforeMessageId: input.beforeMessageId,
        limit: expandCap,
        authorKind: input.senderKind,
      });
      const expandedDecoded = expandedPage.messages.map(postgresProductMessage);
      const expanded = selectFoldAwareHistoryWindow(
        expandedDecoded as readonly FoldableHistoryMessageLike[],
        {
          targetVisibleBlocks: requestedLimit,
          minRawRows: requestedLimit,
          maxRawRows: expandCap,
          absorbSmallHeadToStart: !expandedPage.hasMore,
        },
      );
      return finishHistory(
        expandedPage,
        expanded.messages as Record<string, unknown>[],
        expandedPage.hasMore || expanded.hasMoreFromScan,
      );
    },
  );
  const { result, candidates, hasMore: baseHasMore } = loaded;
  const ordered = forward ? candidates : candidates.slice().reverse();
  const selected: typeof candidates = [];
  let pageBytes = 0;
  const pageByteBudget = 4 * 1024 * 1024;
  for (const message of ordered) {
    const bytes = utf8ByteLength(JSON.stringify(message)) + 512;
    if (pageBytes + bytes > pageByteBudget) {
      if (selected.length === 0) throw new MessageAuthorityError(
        "history_message_exceeds_page_budget", 413, "Message exceeds the history page byte budget");
      break;
    }
    selected.push(message);
    pageBytes += bytes;
  }
  const messages = forward ? selected : selected.slice().reverse();
  return {
    channelId,
    messages,
    hasMore: baseHasMore || selected.length < candidates.length,
    historyHeadSequence: result.historyHeadSequence,
    contentAuthority: { protocolVersion: 1, contentRevision: result.contentRevision },
    principalAckedSequence: result.principalAckedSequence,
    ...(result.principalFreshInkReadState
      ? { principalFreshInkReadState: result.principalFreshInkReadState }
      : {}),
    fullHistory: {
      sources: ["postgres-authority", "immutable-payload-objects"],
      independentOfLongLivedProjection: true,
      admissibleForSteadyState: true,
      canCompleteWithoutLongLivedProjection: true,
    },
  };
}

export async function postgresMessageEditedSince(
  env: Env,
  input: {
    channelId: string;
    principal: AuthorityPrincipal;
    editedAfter: string;
    maxSequence: number;
    limit?: number;
    snapshotFromSequence?: number;
    editedVersions?: Record<string, number>;
    afterEditedAt?: string;
    afterSequence?: number;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<{
  entries: Array<{
    message: Record<string, unknown>;
    notifyAgentsMaxVersion: number | null;
    notifyMentionScope: string | null;
    notifyingEdits: readonly {
      version: number;
      mentionScope: string | null;
      occurredAt: string;
      body: string | null;
      bodyHash: string | null;
    }[];
  }>;
  hasMore: boolean;
  nextCursor?: { editedAt: string; sequence: number };
}> {
  const { value: result } = await runChannelReadWithCachedRoute(
    env,
    input,
    "message-edited-since",
    dependencies,
    async ({ authorityDatabase, repository, requestId, channelId: scopedChannelId, actor, route }) => {
      const page = await readChannelEditedMessagesSince(authorityDatabase, {
        requestId,
        spaceId: route.spaceId,
        channelId: scopedChannelId,
        principal: actor,
        resolvedPlacement: route.placement,
        editedAfter: input.editedAfter,
        maxSequence: input.maxSequence,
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
        requestId,
        spaceId: route.spaceId,
        channelId: scopedChannelId,
        placement: route.placement,
        messages: entries.map((entry) => entry.message),
      });
      return {
        entries,
        hasMore: page.hasMore,
        ...(page.nextCursor ? { nextCursor: page.nextCursor } : {}),
      };
    },
  );
  return result;
}

const BATCH_TAILS_PER_CHANNEL_BYTE_BUDGET = DEFAULT_BATCH_TAIL_PER_CHANNEL_MAX_BYTES;
const BATCH_TAILS_TOTAL_BYTE_BUDGET = DEFAULT_BATCH_TAIL_TOTAL_MAX_BYTES;

/**
 * Batch-reads the newest tail window for up to 32 Channels in one Space in a
 * single PostgreSQL `single_read` round trip. Enforces per-Channel and
 * batch-wide wire-byte budgets inside SQL before JSONB aggregation so large
 * Channels neither pull megabytes over Hyperdrive nor starve later Channels.
 */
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
  input: {
    readonly spaceId: string;
    readonly channelIds: readonly string[];
    readonly limit?: number;
    readonly principal: AuthorityPrincipal;
  },
  dependencies: { database?: AuthorityDatabase } = {},
): Promise<{ tails: PostgresBatchChannelHistoryTail[] }> {
  const actor = principal(input.principal);
  const authorityDatabase = dependencies.database ?? database(env);
  // Mirror `DEFAULT_BATCH_TAIL_LIMIT` (25) in `@xmatrix/db` so omitted `limit`
  // expands to the exact same 25 visible-block target as an explicit `limit: 25`.
  const requestedLimit = input.limit ?? 25;
  const expandCap = MAX_BATCH_FOLD_EXPANDED_HISTORY_LIMIT;
  const requestId = `message-batch-tails:${crypto.randomUUID()}`;
  const result = await readBatchChannelHistoryTails(authorityDatabase, {
    requestId,
    spaceId: input.spaceId,
    channelIds: input.channelIds,
    limit: input.limit,
    ...(expandCap > requestedLimit ? { expandFoldedTo: expandCap } : {}),
    perChannelMaxBytes: BATCH_TAILS_PER_CHANNEL_BYTE_BUDGET,
    totalMaxBytes: BATCH_TAILS_TOTAL_BYTE_BUDGET,
    principal: actor,
  });
  const decodedByChannel = new Map<string, {
    messages: Record<string, unknown>[];
    hasMore: boolean;
    historyHeadSequence: number;
    contentRevision: number;
    hasPageEdits?: boolean;
    emptyMemoryContext?: true;
  }>();
  const setDecodedTail = (
    tail: (typeof result.tails)[number],
    messages: Record<string, unknown>[],
    hasMore: boolean,
  ) => {
    decodedByChannel.set(tail.channelId, {
      messages,
      hasMore,
      historyHeadSequence: tail.historyHeadSequence,
      contentRevision: tail.contentRevision,
      ...(tail.hasPageEdits !== undefined ? { hasPageEdits: tail.hasPageEdits } : {}),
      ...(tail.emptyMemoryContext ? { emptyMemoryContext: true } : {}),
    });
  };
  const storeFoldSelectedTail = (
    tail: (typeof result.tails)[number],
    decoded: Record<string, unknown>[],
  ) => {
    const selection = selectFoldAwareHistoryWindow(
      decoded as readonly FoldableHistoryMessageLike[],
      {
        targetVisibleBlocks: requestedLimit,
        minRawRows: requestedLimit,
        maxRawRows: expandCap,
        absorbSmallHeadToStart: !tail.hasMore && !tail.byteTrimmed,
      },
    );
    setDecodedTail(tail, selection.messages as Record<string, unknown>[], tail.hasMore || selection.hasMoreFromScan);
  };
  const underfilledChannelIds: string[] = [];
  let phase1EstimatedBytes = 0;
  for (const tail of result.tails) {
    const decoded = tail.messages.map(postgresProductMessage);
    for (const entry of decoded) {
      phase1EstimatedBytes += utf8ByteLength(JSON.stringify(entry)) + 256;
    }
    if (tail.foldExpanded && expandCap > requestedLimit && decoded.length > 0) {
      storeFoldSelectedTail(tail, decoded);
      continue;
    }
    setDecodedTail(tail, decoded, tail.hasMore);
    if (!tail.foldExpanded && !tail.byteTrimmed && expandCap > requestedLimit && tail.hasMore && decoded.length > 0) {
      const fold = selectFoldAwareHistoryWindow(
        decoded as readonly FoldableHistoryMessageLike[],
        { targetVisibleBlocks: requestedLimit, minRawRows: requestedLimit, maxRawRows: expandCap },
      );
      if (fold.visibleBlocks < requestedLimit) {
        underfilledChannelIds.push(tail.channelId);
      }
    }
  }
  const remainingByteBudget = Math.max(0, BATCH_TAILS_TOTAL_BYTE_BUDGET - phase1EstimatedBytes);
  if (underfilledChannelIds.length > 0 && remainingByteBudget >= 32 * 1024) {
    const expanded = await readBatchChannelHistoryTails(authorityDatabase, {
      requestId: `${requestId}:fold`,
      spaceId: input.spaceId,
      channelIds: underfilledChannelIds,
      limit: expandCap,
      perChannelMaxBytes: BATCH_TAILS_PER_CHANNEL_BYTE_BUDGET,
      totalMaxBytes: Math.min(BATCH_TAILS_TOTAL_BYTE_BUDGET, remainingByteBudget),
      principal: actor,
    });
    for (const tail of expanded.tails) {
      storeFoldSelectedTail(tail, tail.messages.map(postgresProductMessage));
    }
  }
  const tails: PostgresBatchChannelHistoryTail[] = [];
  let totalBytes = 0;
  for (const tail of result.tails) {
    const resolved = decodedByChannel.get(tail.channelId);
    if (!resolved) continue;
    const decoded = resolved.messages;
    const kept: Record<string, unknown>[] = [];
    let channelBytes = 0;
    // Walk newest-first so if budget truncates a large Channel, we keep its newest tail
    // and never let one large Channel drop all remaining Channels in the batch.
    for (let i = decoded.length - 1; i >= 0; i -= 1) {
      const entry = decoded[i]!;
      const bytes = utf8ByteLength(JSON.stringify(entry)) + 256;
      const isNewestChannelRow = kept.length === 0;
      if (
        (!isNewestChannelRow && channelBytes + bytes > BATCH_TAILS_PER_CHANNEL_BYTE_BUDGET)
        || totalBytes + bytes > BATCH_TAILS_TOTAL_BYTE_BUDGET
      ) {
        break;
      }
      kept.push(entry);
      channelBytes += bytes;
      totalBytes += bytes;
    }
    if (decoded.length > 0 && kept.length === 0) {
      continue;
    }
    kept.reverse();
    const agentMessageIds = resolved.hasPageEdits === false
      ? kept
        .filter((entry) => {
          const from = entry.from as { kind?: unknown } | undefined;
          return from?.kind === "agent" && typeof entry.messageId === "string" && entry.messageId.length > 0;
        })
        .map((entry) => entry.messageId as string)
      : undefined;
    tails.push({
      channelId: tail.channelId,
      messages: kept,
      hasMore: resolved.hasMore || kept.length < decoded.length,
      historyHeadSequence: resolved.historyHeadSequence,
      contentAuthority: { protocolVersion: 1, contentRevision: resolved.contentRevision },
      ...(resolved.emptyMemoryContext ? { emptyMemoryContext: true } : {}),
      ...(agentMessageIds !== undefined
        ? { pageEdits: { spaceId: input.spaceId, messageIds: agentMessageIds, edits: [] } }
        : {}),
    });
  }
  return { tails };
}

/**
 * Projects ordered outline candidates from a Channel into normalized h1–h3
 * Table of Contents entries (skipping system/event/activity/retired-plan rows
 * and fenced code blocks).
 */
export function projectMessageOutlineCandidates(
  candidates: readonly MessageOutlineCandidate[],
): ChannelOutlineEntry[] {
  const entries: ChannelOutlineEntry[] = [];
  const fenceState: MarkdownFenceTracker = { activeFenceChar: null, activeFenceLen: 0 };
  for (const candidate of candidates) {
    if (candidate.authorKind === "system" || candidate.messageKind === "event") continue;
    if (candidate.messageKind === CHANNEL_ACTIVITY_MESSAGE_KIND || candidate.messageKind === CHANNEL_QUIET_MESSAGE_KIND) continue;
    const bundle = candidate.payloadBundleBase64
      ? decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(candidate.payloadBundleBase64))
      : undefined;
    const body = bundle?.body ?? candidate.legacyBody ?? "";
    if (!body) continue;
    const rich = relayV2MessageRichFieldsFromBundle(bundle ?? null);
    const metadata = rich.appMetadata;
    if (metadata && isRetiredPlanActivity(metadata)) continue;
    if (!isOutlineEligibleChannelBody(body, metadata)) continue;
    let headingIndexInMessage = 0;
    let offset = 0;
    while (offset <= body.length) {
      const nl = body.indexOf("\n", offset);
      const lineEnd = nl === -1 ? body.length : nl;
      const heading = scanMarkdownHeadingLine(body.slice(offset, lineEnd), fenceState);
      if (heading && heading.level <= 3) {
        const title = plainOutlineHeadingText(heading.title);
        if (title) {
          entries.push({
            level: heading.level as ChannelOutlineHeadingLevel,
            title,
            messageId: candidate.messageId,
            sequence: candidate.timelineSequence,
            ...(candidate.position ? { position: candidate.position } : {}),
            headingIndexInMessage,
          });
          headingIndexInMessage += 1;
        }
      }
      if (nl === -1) break;
      offset = nl + 1;
    }
  }
  return entries;
}

export async function postgresDocumentWindows(
  env: Env,
  input: { channelId: string; principal: AuthorityPrincipal; messageIds: readonly string[] },
  dependencies: PostgresMessageDependencies = {},
) {
  const { value } = await runChannelReadWithCachedRoute(env, input, "document-window", dependencies,
    ({ authorityDatabase, requestId, channelId, actor, route }) => readChannelDocumentWindows(authorityDatabase, {
      requestId, spaceId: route.spaceId, channelId, principal: actor,
      resolvedPlacement: route.placement, messageIds: input.messageIds,
    }));
  return new Map([...value].map(([id, rows]) =>
    [id, rows.map(row => postgresProductMessage(row) as unknown as ChannelMessage)]));
}

export async function postgresMessageOutline(
  env: Env,
  input: { channelId: string; principal: AuthorityPrincipal; limit?: number },
  dependencies: PostgresMessageDependencies = {},
): Promise<ChannelOutlineResponse> {
  const { channelId, value: candidates } = await runChannelReadWithCachedRoute(
    env,
    input,
    "message-outline",
    dependencies,
    ({ repository, requestId, channelId: scopedChannelId, actor, route }) => repository.outlineCandidates({
      requestId,
      spaceId: route.spaceId,
      channelId: scopedChannelId,
      principal: actor,
      resolvedPlacement: route.placement,
      limit: input.limit,
    }),
  );
  return {
    channelId,
    entries: projectMessageOutlineCandidates(candidates),
  };
}

function postgresProductThreadSummary(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const summary = value as Record<string, unknown>;
  const channelId = typeof summary.channelId === "string" ? summary.channelId : "";
  const updatedAt = typeof summary.updatedAt === "string" ? summary.updatedAt : "";
  const replyCount = Number(summary.replyCount);
  if (!channelId || !updatedAt || !Number.isSafeInteger(replyCount) || replyCount < 0) return undefined;
  const replies = Array.isArray(summary.replies)
    ? summary.replies.filter((reply): reply is Record<string, unknown> =>
      Boolean(reply) && typeof reply === "object" && !Array.isArray(reply))
      .slice(0, 2)
      .map(postgresProductMessage)
    : [];
  return {
    channelId,
    updatedAt,
    replyCount,
    replies,
  };
}

export function postgresProductMessage(message: Record<string, unknown>): Record<string, unknown> {
    const payload = typeof message.payloadBundleBase64 === "string"
      ? decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(message.payloadBundleBase64))
      : null;
    const senderKind = String(message.senderKind || "user");
    const senderId = String(message.senderId || "");
    const rich = relayV2MessageRichFieldsFromBundle(payload);
    const thread = postgresProductThreadSummary(message.threadSummary);
    // A recalled or deleted row has no snapshot; history resolves its author.
    const tombstoneSender = message.tombstoneSender && typeof message.tombstoneSender === "object" &&
        !Array.isArray(message.tombstoneSender)
      ? message.tombstoneSender as Record<string, unknown> : undefined;
    return {
      messageId: message.messageId,
      channelId: message.channelId,
      sequence: message.sequence,
      ...(typeof message.position === "string" && message.position.length > 0
        ? { position: message.position } : {}),
      ...(typeof message.parentMessageId === "string" && message.parentMessageId.length > 0
        ? { parentMessageId: message.parentMessageId } : {}),
      ...(rich.afterMessageId ? { afterMessageId: rich.afterMessageId } : {}),
      ...(payload ? messagePublicationEvidence(message) : {}),
      from: payload
        ? productMessageSenderPresentation(payload.senderSnapshot, senderKind, senderId)
        : tombstoneSender && (senderKind === "user" || senderKind === "agent")
          ? productMessageSenderPresentation(tombstoneSender, senderKind, senderId)
          : { identityId: senderKind === "user" ? `user:${senderId}` : senderId,
              kind: senderKind, label: senderId, userId: senderKind === "user" ? senderId : "", email: "" },
      body: message.recalledAt ? "" : payload?.body ?? "",
      sentAt: message.sentAt,
      ...(message.editedAt && !message.recalledAt ? { editedAt: message.editedAt } : {}),
      ...(message.editedAt && !message.recalledAt && typeof payload?.residual?.editStart === "number"
        && Number.isSafeInteger(payload.residual.editStart) && payload.residual.editStart >= 0
        && payload.residual.editStart <= payload.body.length ? { editStart: payload.residual.editStart } : {}),
      ...(message.editedAt && !message.recalledAt && editedByFromMetadata(rich.appMetadata)
        ? { editedBy: editedByFromMetadata(rich.appMetadata) } : {}),
      ...(message.movedAt && !message.recalledAt ? { movedAt: message.movedAt } : {}),
      ...(message.recalledAt ? { recalledAt: message.recalledAt } : {}),
      ...(payload ? {
        messageKind: message.messageKind,
        payloadSchemaVersion: message.payloadSchemaVersion,
        senderSnapshot: payload.senderSnapshot,
        ...(Object.prototype.hasOwnProperty.call(payload, "residual")
          ? { messageResidual: payload.residual }
          : {}),
        ...(!message.recalledAt && !message.deletedAt ? { bodyHash: message.bodyHash } : {}),
        senderSnapshotDigest: message.senderSnapshotDigest,
        recordDigest: message.recordDigest,
      } : {}),
      reactions: message.reactions,
      annotations: message.annotations,
      ...(!message.recalledAt && questionnaireStateOf(message.annotations)
        ? { questionnaireState: questionnaireStateOf(message.annotations) } : {}),
      ...(!message.recalledAt && commandResultOf(message.annotations)
        ? { commandResult: commandResultOf(message.annotations) } : {}),
      // A withdrawn message withdraws its files too: their bytes already answer 404.
      attachments: message.recalledAt || message.deletedAt ? [] : Array.isArray(message.attachments)
        ? message.attachments.map((attachment: Record<string, unknown>) => ({
            ...attachment,
            channelId: message.channelId,
            messageId: message.messageId,
            kind: attachmentKind(String(attachment.mimeType ?? ""), String(attachment.name ?? "")),
          }))
        : message.attachments,
      ...(rich.replyToMessageId ? { replyToMessageId: rich.replyToMessageId } : {}),
      ...(rich.appMetadata ? { metadata: rich.appMetadata } : {}),
      ...(thread ? { thread } : {}),
    };
}

export async function postgresMessageAcknowledge(
  env: Env,
  channelIdValue: string,
  input: Record<string, unknown>,
  dependencies: PostgresMessageDependencies & { spaceId?: string } = {},
) {
  const { commandId, actor, requestId, channelId, spaceId, messages } =
    await postgresMessageCommandContextFromDependencies(
      env, channelIdValue, input, "message-ack", dependencies, dependencies.spaceId,
    );
  const sequence = input.sequence === undefined ? undefined : Number(input.sequence);
  const messageId = input.messageId === undefined ? undefined : bounded(input.messageId, "messageId");
  const freshInkSeenAt = typeof input.freshInkSeenAt === "string" ? input.freshInkSeenAt : undefined;
  const freshInkSeenBlocks = input.freshInkSeenBlocks && typeof input.freshInkSeenBlocks === "object" && !Array.isArray(input.freshInkSeenBlocks)
    ? input.freshInkSeenBlocks as Record<string, string>
    : undefined;
  const optionalAckFields = {
    ...(input.responded === true ? { responded: true } : {}),
    ...(typeof input.respondedMessageId === "string" ? { respondedMessageId: input.respondedMessageId } : {}),
    ...(freshInkSeenAt === undefined ? {} : { freshInkSeenAt }),
    ...(freshInkSeenBlocks === undefined ? {} : { freshInkSeenBlocks }),
  };
  const requestDigest = await sha256Hex(canonicalJson({
    channelId, principal: actor,
    ...(sequence === undefined ? {} : { sequence }),
    ...(messageId === undefined ? {} : { messageId }),
    ...optionalAckFields,
  }));
  return messages.acknowledge({
    requestId, commandId, requestDigest, spaceId, channelId, principal: actor, sequence, messageId,
    ...optionalAckFields,
  });
}

export interface CollaborativeChannelBlockSnapshot {
  crdtState?: Uint8Array;
  spaceId: string;
  channelId: string;
  blockId: string;
  body: string;
  entityVersion: number;
  canEdit: boolean;
  hasAttachments?: boolean;
}

export async function channelDocumentSessionAccess(env: Env, channelId: string, id: string) {
  const { actor, requestId, authorityDatabase, spaceId } = await postgresMessageQueryContextFromDependencies(
    env, { channelId, principal: { kind: "user", id } }, "document.session.access", {},
  );
  const spaces = new PostgresSpaceControlRepository(authorityDatabase, configuredShardId(env));
  return spaces.getChannel({ requestId, spaceId, channelId, principal: actor });
}

/**
 * Authorizes a Human caller against `channel_get_v5` (`can_write`) and loads a
 * collaboratively editable Channel prose block for per-block Y.Doc CRDT hydration.
 * Fails closed on non-members (404), read-only viewers / Agents (403), and
 * recalled, deleted, archived, streaming, system, app, or card blocks (409).
 */
async function loadAuthorizedChannelBlockBundle(
  env: Env,
  input: {
    channelId: string;
    blockId: string;
    principal: AuthorityPrincipal;
    operation: string;
    requireWrite: boolean;
    allowAgent?: boolean;
  },
  dependencies: PostgresMessageDependencies = {},
) {
  const { actor, requestId, authorityDatabase, channelId, spaceId, messages } =
    await postgresMessageQueryContextFromDependencies(
      env,
      { channelId: input.channelId, principal: input.principal },
      input.operation,
      dependencies,
    );
  const blockId = bounded(input.blockId, "blockId");
  const spaceControl = new PostgresSpaceControlRepository(
    authorityDatabase,
    configuredShardId(env),
  );
  const channelAccess = await spaceControl.getChannel({
    requestId,
    spaceId,
    channelId,
    principal: actor,
  });
  if (input.requireWrite) {
    const principalPermitted = actor.kind === "user" || (input.allowAgent === true && actor.kind === "agent");
    if (!principalPermitted || !channelAccess.canWrite) {
      throw new MessageAuthorityError(
        "channel_write_forbidden",
        403,
        "Channel write permission is required to co-edit blocks",
      );
    }
  } else if (!channelAccess.canRead) {
    throw new MessageAuthorityError("channel_read_forbidden", 403, "Channel read permission is required");
  }
  const candidate = await messages.mutationCandidate({
    requestId,
    spaceId,
    channelId,
    messageId: blockId,
    principal: actor,
    loadDocument: input.operation === "channel-block-yjs-read",
    ...(input.requireWrite ? { family: "edit-message" as const } : { access: "participant" as const }),
  });
  if (candidate.recalledAt) {
    throw new MessageAuthorityError("message_recalled", 409, "Recalled blocks cannot be accessed");
  }
  if (candidate.deletedAt) {
    throw new MessageAuthorityError("message_deleted", 409, "Deleted blocks cannot be accessed");
  }
  if (typeof candidate.payloadBundleBase64 !== "string") {
    throw new MessageAuthorityError(
      "message_payload_not_local",
      409,
      "Archived message payload must be restored before access",
    );
  }
  const bundle = decodeRelayV2MessagePayloadBundle(
    base64UrlDecodeBytes(candidate.payloadBundleBase64),
  );
  return { spaceId, channelId, blockId, candidate, bundle, channel: channelAccess.channel };
}

/** Only already published, accessible user records can establish a voice association. */
export async function postgresReadVoiceSource(env: Env, input: {
  channelId: string; blockId: string; principal: AuthorityPrincipal;
}) {
  const { spaceId, candidate, bundle, channel } = await loadAuthorizedChannelBlockBundle(env, {
    ...input, operation: "voice-source", requireWrite: false,
  });
  return { spaceId, mode: (channel as { mode?: string }).mode,
    authorId: candidate.senderKind === "user" ? candidate.senderId : undefined,
    body: bundle.body, metadata: bundle.residual?.appMetadata };
}

/**
 * Authorizes a reader of `channelId` and decodes a single non-deleted,
 * non-recalled message's Markdown body (e.g. for embedded GitHub file reads).
 */
export async function postgresReadChannelBlockText(
  env: Env,
  input: {
    channelId: string;
    blockId: string;
    principal: AuthorityPrincipal;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<{ spaceId: string; channelId: string; blockId: string; body: string }> {
  const { spaceId, channelId, blockId, bundle } = await loadAuthorizedChannelBlockBundle(
    env,
    { ...input, operation: "channel-block-text-read", requireWrite: false },
    dependencies,
  );
  return { spaceId, channelId, blockId, body: bundle.body };
}

export async function postgresReadCollaborativeChannelBlock(
  env: Env,
  input: {
    channelId: string;
    blockId: string;
    principal: AuthorityPrincipal;
    allowAgent?: boolean;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<CollaborativeChannelBlockSnapshot> {
  const { spaceId, channelId, blockId, candidate, bundle } = await loadAuthorizedChannelBlockBundle(
    env,
    { ...input, operation: "channel-block-yjs-read", requireWrite: true },
    dependencies,
  );
  if (isStreamingBlockMetadata(bundle.residual?.appMetadata)) {
    throw new MessageAuthorityError(
      "block_streaming",
      409,
      "Cannot co-edit a block while it is streaming",
    );
  }
  if (!isCollaborativelyEditableBlock({
    messageId: blockId,
    senderKind: String(candidate.senderKind),
    messageKind: String(candidate.messageKind),
    appMetadata: bundle.residual?.appMetadata,
  })) {
    throw new MessageAuthorityError(
      "message_not_editable",
      409,
      "System, app, and card blocks cannot be edited collaboratively",
    );
  }
  return {
    spaceId,
    channelId,
    blockId,
    body: bundle.body,
    ...(candidate.crdtState instanceof Uint8Array ? { crdtState: candidate.crdtState } : {}),
    entityVersion: Number(candidate.entityVersion),
    canEdit: true,
    hasAttachments: Array.isArray(candidate.attachments) && candidate.attachments.length > 0,
  };
}

const MAX_MESSAGE_MUTATION_CONFLICT_ATTEMPTS = 5;

function normalizeMessageBodyForMerge(body: string): string {
  return trimOuterChar(body.replace(/\r\n?/gu, "\n"), "\n");
}

function prepareTombstoneCandidate(
  env: Env,
  spaceId: string,
  actor: MessagePrincipal,
  candidate: Record<string, unknown>,
  messageId: string,
): {
  previousBody: string | null;
  escalatedAuthorOnly: boolean;
  recordBlockRevision: boolean;
} {
  const isOriginalAuthor = candidate.senderKind === actor.kind && candidate.senderId === actor.id;
  let decodedBundle: ReturnType<typeof decodeRelayV2MessagePayloadBundle> | undefined;
  let previousBody: string | null = null;
  if (typeof candidate.payloadBundleBase64 === "string") {
    try {
      decodedBundle = decodeRelayV2MessagePayloadBundle(
        base64UrlDecodeBytes(candidate.payloadBundleBase64),
      );
      previousBody = decodedBundle.body;
    } catch {
      previousBody = null;
    }
  }
  const isDismissibleProblem =
    actor.kind === "user" &&
    (isDismissibleProblemMessageKind(candidate.messageKind) ||
      isDismissibleProblemNoticeMetadata(
        decodedBundle?.residual?.appMetadata as Record<string, unknown> | undefined,
      ));
  const gate = tombstoneMutationGate({
    isOriginalAuthor,
    isStreaming: Boolean(decodedBundle && isStreamingBlockMetadata(decodedBundle.residual?.appMetadata)),
    isCollaborativelyEditable:
      isCollaborativelyEditableBlock({
        messageId,
        senderKind: String(candidate.senderKind),
        messageKind: String(candidate.messageKind),
        appMetadata: decodedBundle?.residual?.appMetadata,
      }) || isDismissibleProblem,
    actorIsUser: actor.kind === "user",
    revisionsFlagEnabled: isBlockRevisionsEnabled(env, spaceId),
  });
  if (gate.verdict === "reject_streaming") {
    throw new MessageAuthorityError(
      "block_streaming",
      409,
      "Cannot remove a block while it is streaming",
    );
  }
  if (gate.verdict === "reject_not_editable") {
    throw new MessageAuthorityError(
      "message_not_editable",
      409,
      "System, app, and card blocks cannot be removed collaboratively",
    );
  }
  return {
    previousBody,
    escalatedAuthorOnly: gate.verdict === "allow_author_escalated",
    recordBlockRevision: gate.recordBlockRevision,
  };
}

function buildTombstoneProductMessage(
  candidate: Record<string, unknown>,
  input: {
    messageId: string;
    channelId: string;
    sequence: unknown;
    entityVersion: unknown;
    kind: "recall" | "delete";
    recalledAt?: unknown;
    deletedAt?: unknown;
  },
): Record<string, unknown> {
  return {
    messageId: input.messageId,
    channelId: input.channelId,
    sequence: input.sequence,
    entityVersion: input.entityVersion,
    ...(typeof candidate.position === "string" && candidate.position.length > 0
      ? { position: candidate.position } : {}),
    ...(typeof candidate.parentMessageId === "string" && candidate.parentMessageId.length > 0
      ? { parentMessageId: candidate.parentMessageId } : {}),
    from: postgresProductMessage(candidate).from,
    body: "",
    sentAt: candidate.sentAt,
    ...(input.kind === "delete"
      ? { deletedAt: input.deletedAt } : { recalledAt: input.recalledAt }),
  };
}

function decodeLocalPayloadBundle(
  candidate: Record<string, unknown>,
): ReturnType<typeof decodeRelayV2MessagePayloadBundle> {
  if (typeof candidate.payloadBundleBase64 !== "string") {
    throw new MessageAuthorityError(
      "message_payload_not_local", 409, "Archived message payload must be restored before mutation",
    );
  }
  return decodeRelayV2MessagePayloadBundle(
    base64UrlDecodeBytes(candidate.payloadBundleBase64),
  );
}

function prepareUpdatedRelayRecord(
  candidate: Record<string, unknown>,
  input: {
    messageId: string;
    channelId: string;
    expectedEntityVersion: number;
    editedAt: string;
    body: string;
    senderSnapshot: ReturnType<typeof decodeRelayV2MessagePayloadBundle>["senderSnapshot"];
    residual?: Record<string, unknown>;
  },
) {
  return prepareRelayV2MessageRecord({
    messageId: input.messageId,
    channelId: input.channelId,
    timelineSequence: Number(candidate.sequence),
    senderKind: String(candidate.senderKind),
    senderId: String(candidate.senderId),
    messageKind: String(candidate.messageKind),
    payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
    entityVersion: input.expectedEntityVersion + 1,
    sentAt: String(candidate.sentAt),
    editedAt: input.editedAt,
    body: input.body,
    senderSnapshot: input.senderSnapshot,
    ...(input.residual === undefined ? {} : { residual: input.residual }),
  });
}

export async function reanchorTargetInlineComments(
  authorityDatabase: AuthorityDatabase,
  input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
    readonly targetMessageId: string;
    readonly targetParentMessageId?: string | null;
    readonly previousBody: string;
    readonly nextBody: string;
    readonly editedAt: string;
  },
): Promise<Record<string, unknown>[]> {
  if (
    !input.previousBody
    || input.previousBody === input.nextBody
    || parseInlineCommentBlock(input.previousBody)
    || parseInlineCommentBlock(input.nextBody)
  ) {
    return [];
  }
  const candidates = await listTargetInlineCommentCandidates(authorityDatabase, {
    requestId: `${input.requestId}:comment-scan`.slice(0, 200),
    spaceId: input.spaceId,
    channelId: input.channelId,
    targetMessageId: input.targetMessageId,
    targetParentMessageId: input.targetParentMessageId,
  }).catch((error: unknown) => {
    captureServerErrorDiagnostic("message_edit.inline_comment_scan", error, {
      channelId: input.channelId,
      targetMessageId: input.targetMessageId,
    });
    return [];
  });

  const updatedFrames: Record<string, unknown>[] = [];
  let project: ReturnType<typeof documentPassageTransform> | undefined;
  for (const commentRow of candidates) {
    let commentBundle: ReturnType<typeof decodeRelayV2MessagePayloadBundle>;
    try {
      commentBundle = decodeRelayV2MessagePayloadBundle(
        base64UrlDecodeBytes(commentRow.payloadBundleBase64),
      );
    } catch {
      continue;
    }
    const parsed = parseInlineCommentBlock(commentBundle.body);
    if (!parsed || parsed.targetMessageId !== input.targetMessageId || parsed.status === "resolved") {
      continue;
    }
    // A cleared legacy fence retains its quote as evidence. It has no position.
    if (!parsed.range) continue;
    project ??= documentPassageTransform(input.previousBody, input.nextBody);
    const moved = project(parsed.range);
    const nextCommentBody = withInlineCommentAnchor(commentBundle.body, moved
      ? { range: moved.range, quote: moved.text || parsed.quote }
      : { clearRange: true });
    if (nextCommentBody === commentBundle.body) continue;
    try {
      const prepared = await prepareUpdatedRelayRecord(
        commentRow,
        {
          messageId: commentRow.messageId,
          channelId: input.channelId,
          expectedEntityVersion: commentRow.entityVersion,
          editedAt: input.editedAt,
          body: nextCommentBody,
          senderSnapshot: commentBundle.senderSnapshot,
          ...(commentBundle.residual === undefined ? {} : { residual: commentBundle.residual }),
        },
      );
      const stored = postgresPreparedMessage(prepared);
      const persisted = await updateInlineCommentAnchorMessage(authorityDatabase, {
        requestId: `${input.requestId}:comment:${commentRow.messageId}`.slice(0, 200),
        spaceId: input.spaceId,
        channelId: input.channelId,
        messageId: commentRow.messageId,
        expectedVersion: commentRow.entityVersion,
        prepared: stored,
        editedAt: input.editedAt,
      });
      if (!persisted.updated) continue;
      updatedFrames.push({
        ...postgresProductMessage({
          ...commentRow,
          payloadBundleBase64: stored.payloadBundleBase64,
          bodyHash: stored.bodyHash,
          senderSnapshotDigest: stored.senderSnapshotDigest,
          recordDigest: stored.recordDigest,
          editedAt: persisted.editedAt ?? input.editedAt,
        }),
        entityVersion: persisted.entityVersion ?? commentRow.entityVersion + 1,
      });
    } catch (error: unknown) {
      captureServerErrorDiagnostic("message_edit.inline_comment_reanchor", error, {
        channelId: input.channelId,
        targetMessageId: input.targetMessageId,
        commentMessageId: commentRow.messageId,
      });
    }
  }
  return updatedFrames;
}

async function prepareEditedCandidate(
  env: Env,
  input: {
    spaceId: string;
    channelId: string;
    messageId: string;
    actor: MessagePrincipal;
    candidate: Record<string, unknown>;
    expectedEntityVersion: number;
    family: "edit-message" | "message-rich-reply-app-metadata";
    incomingBody: unknown;
    baseBody?: string;
    fold?: unknown;
    actorSnapshot?: Record<string, unknown>;
    appMetadata?: unknown;
    replyToMessageId?: unknown;
  },
): Promise<{
  bundle: ReturnType<typeof decodeRelayV2MessagePayloadBundle>;
  body: string;
  incomingBody: string;
  editedAt: string;
  stored: ReturnType<typeof postgresPreparedMessage>;
  recordBlockRevision: boolean;
  mergeDroppedIncoming: boolean;
  editedBy?: Record<string, unknown>;
}> {
  const { spaceId, channelId, messageId, actor, candidate, expectedEntityVersion, family, actorSnapshot } = input;
  const bundle = decodeLocalPayloadBundle(candidate);
  const incomingBody = family === "edit-message"
    ? (input.incomingBody === undefined && input.fold !== undefined ? bundle.body : input.incomingBody)
    : bundle.body;
  if (typeof incomingBody !== "string" || utf8ByteLength(incomingBody) > 64 * 1024) {
    throw new MessageAuthorityError("invalid_command", 400, "body is invalid");
  }
  const isOriginalAuthor = candidate.senderKind === actor.kind && candidate.senderId === actor.id;
  if (family === "edit-message" && !isOriginalAuthor &&
      isStreamingBlockMetadata(bundle.residual?.appMetadata)) {
    throw new MessageAuthorityError(
      "block_streaming", 409, "Cannot co-edit a block while it is streaming",
    );
  }
  if (family === "edit-message" && !isOriginalAuthor && !isCollaborativelyEditableBlock({
    messageId,
    senderKind: String(candidate.senderKind),
    messageKind: String(candidate.messageKind),
    appMetadata: bundle.residual?.appMetadata,
  })) {
    throw new MessageAuthorityError(
      "message_not_editable", 409, "System, app, and card blocks cannot be edited collaboratively",
    );
  }
  const existingAppMetadata = bundle.residual?.appMetadata &&
    typeof bundle.residual.appMetadata === "object" && !Array.isArray(bundle.residual.appMetadata)
    ? bundle.residual.appMetadata as Record<string, unknown>
    : undefined;
  const candidateAttachments = Array.isArray(candidate.attachments) ? candidate.attachments : [];
  let body = family === "edit-message"
    ? canonicalizeAttachmentRefsByList(incomingBody, candidateAttachments)
    : incomingBody;
  let mergeDroppedIncoming = false;
  if (family === "edit-message") {
    if (input.baseBody !== undefined) {
      const normalizedBase = canonicalizeAttachmentRefsByList(
        normalizeMessageBodyForMerge(input.baseBody),
        candidateAttachments,
      );
      const normalizedCurrent = canonicalizeAttachmentRefsByList(
        normalizeMessageBodyForMerge(bundle.body),
        candidateAttachments,
      );
      const normalizedIncoming = canonicalizeAttachmentRefsByList(
        normalizeMessageBodyForMerge(body),
        candidateAttachments,
      );
      const lastEditedBy = existingAppMetadata?.[LAST_EDITED_BY_METADATA_KEY];
      const sameLastWriter =
        lastEditedBy && typeof lastEditedBy === "object" && !Array.isArray(lastEditedBy)
          ? (() => {
              const rec = lastEditedBy as Record<string, unknown>;
              if (actor.kind === "user") {
                return rec.kind === "user" && (rec.userId === actor.id || rec.identityId === `user:${actor.id}`);
              }
              if (actor.kind === "agent") {
                return rec.kind === "agent"
                  && (rec.agentId === actor.id || rec.instanceId === actor.id || rec.identityId === actor.id);
              }
              return false;
            })()
          : isOriginalAuthor;
      const mergeMode = blockSessionPgMergeMode(
        normalizedBase === normalizedCurrent,
        normalizedIncoming === normalizedCurrent,
        sameLastWriter,
      );
      if (mergeMode === "same_actor_word_merge_or_incoming") {
        // Monotonic prefix continuation by the same last writer never drops any committed characters.
        if (normalizedIncoming.startsWith(normalizedCurrent)) {
          body = normalizedIncoming;
        } else {
          const wordMerge = mergePageWords(
            `${normalizedBase}\n`,
            `${normalizedCurrent}\n`,
            `${normalizedIncoming}\n`,
          );
          body = wordMerge.ok
            ? normalizeMessageBodyForMerge(wordMerge.text)
            : body;
        }
        if (utf8ByteLength(body) > 64 * 1024) {
          throw new MessageAuthorityError("invalid_command", 400, "body is invalid");
        }
      } else if (mergeMode === "cross_actor_converge_prefer_incoming") {
        // Converge cleanly without conflict markers or 409 quarantine banners
        // (matching Pages `page-session.ts` & `channel-block-session.ts`;
        // prior revisions remain preserved in `data.block_revisions`).
        const merged = mergePageConverging(
          `${normalizedBase}\n`,
          `${normalizedCurrent}\n`,
          `${normalizedIncoming}\n`,
          "theirs",
        );
        body = normalizeMessageBodyForMerge(merged.text);
        if (utf8ByteLength(body) > 64 * 1024) {
          throw new MessageAuthorityError("invalid_command", 400, "body is invalid");
        }
      }
    }
    const editAdmission = evaluateMessageAdmission(body, { isSystemFactNotice: false });
    if (editAdmission.rejectRetiredControl) {
      throw new MessageAuthorityError(
        CHANNEL_CONTROL_CONTRACT.singleMessageWriteBoundary.rejectionCode,
        400,
        editAdmission.notice ?? "Imperative agent control commands are retired",
        false,
        editAdmission.retiredControl,
      );
    }
  }
  const existingWorkTarget = existingAppMetadata?.[WORK_TARGET_INSTANCE_KEY];
  const nextAppMetadata = input.appMetadata !== undefined &&
    input.appMetadata && typeof input.appMetadata === "object" && !Array.isArray(input.appMetadata)
    ? {
        ...stripCallerWorkTargetMetadata(input.appMetadata as Record<string, unknown>),
        ...(typeof existingWorkTarget === "string" ? { [WORK_TARGET_INSTANCE_KEY]: existingWorkTarget } : {}),
      }
    : input.appMetadata;
  const editAppMetadata = (() => {
    if (family !== "edit-message") return undefined;
    let next: Record<string, unknown> | undefined = existingAppMetadata;
    if (!isOriginalAuthor && actorSnapshot) {
      next = { ...next, [LAST_EDITED_BY_METADATA_KEY]: actorSnapshot };
    } else if (isOriginalAuthor && next &&
        Object.prototype.hasOwnProperty.call(next, LAST_EDITED_BY_METADATA_KEY)) {
      const { [LAST_EDITED_BY_METADATA_KEY]: _cleared, ...rest } = next;
      next = Object.keys(rest).length > 0 ? rest : undefined;
    }
    if (input.fold === null) {
      if (next && Object.prototype.hasOwnProperty.call(next, BLOCK_FOLD_METADATA_KEY)) {
        const { [BLOCK_FOLD_METADATA_KEY]: _clearedFold, ...rest } = next;
        next = Object.keys(rest).length > 0 ? rest : undefined;
      }
    } else if (input.fold !== undefined) {
      const normalizedFold = normalizeBlockFold(input.fold, body);
      if (!normalizedFold) {
        throw new MessageAuthorityError("invalid_command", 400, "fold is invalid");
      }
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
        // Keep only a coordinate with the committed body. A cold history read
        // can then locate a change without loading or disclosing an old revision.
        const nextResidual: Record<string, unknown> = { ...bundle.residual };
        if (bundle.body !== body) nextResidual.editStart = commonAffixLengths(bundle.body, body).prefix;
        else delete nextResidual.editStart;
        if (editAppMetadata) nextResidual.appMetadata = editAppMetadata;
        else delete nextResidual.appMetadata;
        return Object.keys(nextResidual).length > 0 ? nextResidual : undefined;
      })();
  const editedAt = new Date().toISOString();
  const prepared = await prepareUpdatedRelayRecord(candidate, {
    messageId, channelId, expectedEntityVersion, editedAt, body,
    senderSnapshot: bundle.senderSnapshot,
    ...(residual === undefined ? {} : { residual }),
  });
  const stored = postgresPreparedMessage(prepared);
  const recordBlockRevision = family === "edit-message" &&
    (isBlockRevisionsEnabled(env, spaceId) || !isOriginalAuthor);
  const editedBy =
    actorSnapshot ??
    (candidate.from && typeof candidate.from === "object" && !Array.isArray(candidate.from)
      ? (candidate.from as Record<string, unknown>)
      : undefined);
  return {
    bundle, body, incomingBody, editedAt, stored, recordBlockRevision, mergeDroppedIncoming,
    ...(editedBy ? { editedBy } : {}),
  };
}

export async function postgresMessageMutation(
  env: Env,
  family: "edit-message" | "recall-message" | "delete-message" |
    "message-reaction" | "message-annotation" | "document-comment-annotation" | "message-attachment" |
    "message-rich-reply-app-metadata",
  input: Record<string, unknown>,
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const { commandId, actor, requestId, channelId, spaceId, messages, authorityDatabase } =
    await postgresMessageCommandContextFromInput(env, input, "message-mutation", dependencies);
  let messageId = typeof input.messageId === "string" ? input.messageId.trim() : "";
  if (!messageId && family === "message-annotation" && input.action === "remove") {
    messageId = await messages.annotationMessageId({
      requestId, spaceId, channelId,
      annotationId: bounded(input.annotationId, "annotationId"), principal: actor,
    });
  }
  messageId = bounded(messageId, "messageId");
  const { sealedAttachments: _sealedAttachments, skipYjsSync: _skipYjsSync, ...digestInput } = input;
  const requestDigest = await sha256Hex(canonicalJson(JSON.parse(JSON.stringify({
    family, input: digestInput,
  }))));
  const explicitExpectedVersion = input.expectedEntityVersion !== undefined;
  const maxAttempts = explicitExpectedVersion ? 1 : MAX_MESSAGE_MUTATION_CONFLICT_ATTEMPTS;
  let initialCandidateBody: string | undefined;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const candidate = await messages.mutationCandidate({
      requestId, spaceId, channelId, messageId, principal: actor,
      // DB resolves access from MESSAGE_MUTATION_ACCESS[family] as the single source of truth.
      family,
      includeDeleted: family === "delete-message",
    });
    const expectedEntityVersion = explicitExpectedVersion
      ? Number(input.expectedEntityVersion)
      : Number(candidate.entityVersion);
    const base = {
      requestId, commandId, requestDigest, spaceId, channelId, messageId,
      expectedEntityVersion, principal: actor,
    };
    try {
      if (family === "recall-message" || family === "delete-message") {
        const { previousBody, escalatedAuthorOnly, recordBlockRevision } = prepareTombstoneCandidate(
          env, spaceId, actor, candidate, messageId,
        );
        const kind = family === "recall-message" ? "recall" : "delete";
        const result = await messages.tombstone({
          ...base,
          ...(escalatedAuthorOnly ? { escalatedAuthorOnly: true } : {}),
          kind,
          redactedContentHash: REDACTED_CONTENT_HASH,
          recordBlockRevision,
          ...(recordBlockRevision ? { previousBody } : {}),
        });
        return {
          ...result,
          fanoutSpaceId: spaceId,
          tombstoneMessage: buildTombstoneProductMessage(candidate, {
            messageId, channelId, sequence: result.sequence, entityVersion: result.entityVersion,
            kind, recalledAt: result.recalledAt, deletedAt: result.deletedAt,
          }),
        };
      }
      if (family === "edit-message" || family === "message-rich-reply-app-metadata") {
        const actorSnapshot = input.actorSnapshot && typeof input.actorSnapshot === "object" &&
            !Array.isArray(input.actorSnapshot)
          ? input.actorSnapshot as Record<string, unknown>
          : undefined;
        const effectiveBaseBody = typeof input.baseBody === "string"
          ? input.baseBody
          : attempt > 0
            ? initialCandidateBody
            : undefined;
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
        // The voice recorder checkpoints its own versioned transcript. Never
        // execute quoted speech as commands. Manual edits always use body.
        if (input.voiceTranscript !== undefined && (
          actor.kind !== "user" || candidate.senderKind !== "user" || candidate.senderId !== actor.id ||
          !explicitExpectedVersion || input.baseBody !== bundle.body || input.body !== undefined ||
          !bundle.body.startsWith("**Voice transcript**") || !body.startsWith("**Voice transcript**")
        )) {
          throw new MessageAuthorityError("message_edit_conflict", 409, "Voice transcript has changed");
        }
        const sourceExecutionId = typeof input.sourceExecutionId === "string" && input.sourceExecutionId.trim()
          ? input.sourceExecutionId.trim().slice(0, 300)
          : undefined;
        // Only a pre-upgrade DO may supply an earlier, still undelivered baseline.
        const diffBase = typeof input.diffPreviousBody === "string" && input.baseBody === bundle.body
          ? input.diffPreviousBody
          : bundle.body;
        const editScope = family === "edit-message" && typeof input.body === "string" &&
          (actor.kind === "user" || actor.kind === "agent") &&
          (body !== diffBase || input.invocationSelections !== undefined)
          ? effectiveEditMentionScope({ body, from: { kind: candidate.senderKind } }, diffBase)
          : undefined;
        const launchOnEdit = !!editScope && actor.kind === "user";
        // Record the wake scope for every body edit so catch-up matches live
        // delivery; launching a newly added summon is independent of pushing
        // the edit to existing peers.
        const wakeMentionScope = editScope
          ? canonicalEditWakeMentionScope(editScope)
          : null;
        const selectionMatchesBody = body === incomingBody;
        const recoveryOpIds = family === "edit-message" && input.recoveryOpIds !== undefined
          ? normalizeDocumentRecoveryOpIds(input.recoveryOpIds)
          : [];
        const settleRecoveryOpIds = !mergeDroppedIncoming && body !== bundle.body;
        let result: Record<string, unknown>;
        try {
          result = await messages.updatePrepared({
            ...base,
            family,
            editedAt,
            prepared: stored,
            recordBlockRevision,
            previousBody: bundle.body,
            nextBody: body,
            ...(input.liveEdits instanceof LiveDocumentEdits && input.baseBody === bundle.body && incomingBody === body
              ? { treeEdits: input.liveEdits.edits } : {}),
            includeLiveRouting: family === "edit-message",
            wakeMentionScope,
            ...(preparedEdit.editedBy ? { editedBy: preparedEdit.editedBy } : {}),
            ...(recordBlockRevision && sourceExecutionId ? { sourceExecutionId } : {}),
            ...(launchOnEdit ? { launch: true } : {}),
            ...(launchOnEdit && selectionMatchesBody && input.invocationSelections !== undefined
              ? { invocationSelections: input.invocationSelections } : {}),
            ...(recoveryOpIds.length > 0 ? { recoveryOpIds, settleRecoveryOpIds } : {}),
          });
        } catch (updateError: unknown) {
          if (updateError instanceof MessageAuthorityError && updateError.code === "recovery_op_already_settled") {
            throw new MessageAuthorityError(
              updateError.code,
              updateError.status,
              updateError.message,
              updateError.retryable,
              updateError.reason,
              {
                ...updateError.details,
                currentEntityVersion: Number(candidate.entityVersion),
                currentBody: bundle.body,
                rejectedIncomingBody: incomingBody,
              },
            );
          }
          throw updateError;
        }
        if (family !== "edit-message") return result;
        const { liveRouting, ...editResult } = result;
        const editedMessage: Record<string, unknown> = {
          ...postgresProductMessage({
            ...candidate, payloadBundleBase64: stored.payloadBundleBase64, bodyHash: stored.bodyHash,
            senderSnapshotDigest: stored.senderSnapshotDigest, recordDigest: stored.recordDigest,
            editedAt: editResult.editedAt,
          }),
          entityVersion: editResult.entityVersion,
          ...(diffBase !== body ? { previousBody: diffBase } : {}),
        };
        await hydrateInlineChannelMediaAttachments(messages, {
          requestId,
          spaceId,
          channelId,
          messages: [editedMessage],
        });
        const reanchoredCommentMessages = bundle.body !== body
          ? await reanchorTargetInlineComments(authorityDatabase, {
              requestId,
              spaceId,
              channelId,
              targetMessageId: messageId,
              targetParentMessageId: typeof candidate.parentMessageId === "string" ? candidate.parentMessageId : null,
              previousBody: bundle.body,
              nextBody: body,
              editedAt: typeof editResult.editedAt === "string" ? editResult.editedAt : editedAt,
            })
          : [];
        return {
          ...editResult,
          sentAt: String(candidate.sentAt),
          ...(typeof candidate.position === "string" && candidate.position.length > 0 ? { position: candidate.position } : {}),
          ...(typeof candidate.parentMessageId === "string" && candidate.parentMessageId.length > 0
            ? { parentMessageId: candidate.parentMessageId } : {}),
          from: editedMessage.from,
          ...(editedMessage.editedBy ? { editedBy: editedMessage.editedBy } : {}),
          ...(Array.isArray(editedMessage.attachments) ? { attachments: editedMessage.attachments } : {}),
          fanoutSpaceId: spaceId,
          previousBody: bundle.body,
          editRouting: editScope,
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
          ...base, kind: "reaction",
          emoji: bounded(input.emoji, "emoji"),
          reactorLabel: bounded(input.reactorLabel ?? actor.id, "reactorLabel"),
        });
      }
      if (family === "document-comment-annotation") {
        return await messages.mutateCollection({
          ...base,
          kind: "document-comment",
          ...(input.action === "remove" ? { action: "remove" as const } : {}),
          expectedAnnotationVersion: typeof input.expectedAnnotationVersion === "number" ? input.expectedAnnotationVersion : 0,
          annotationId: bounded(input.annotationId, "annotationId"),
          payload: record(input.payload ?? {}, "payload"),
          authorLabel: bounded(input.authorLabel ?? actor.id, "authorLabel"),
        });
      }
      if (family === "message-annotation") {
        if (actor.kind !== "user" ||
            (input.actorUserId !== undefined && input.actorUserId !== actor.id)) {
          throw new MessageAuthorityError("forbidden", 403, "Annotation actor is invalid");
        }
        const action = input.action === "remove" ? "remove" : "upsert";
        return await messages.mutateCollection({
          ...base, kind: "annotation", action,
          annotationId: bounded(input.annotationId, "annotationId"),
          ...(action === "remove" ? {} : {
            namespace: bounded(input.namespace, "namespace"),
            payload: record(input.payload ?? {}, "payload"),
            authorLabel: bounded(input.authorLabel ?? actor.id, "authorLabel"),
          }),
        });
      }
      return await messages.mutateCollection({
        ...base, kind: "attachment",
        action: input.action === "remove" ? "remove" : "add",
        ...(input.action === "remove"
          ? { attachmentId: bounded(input.attachmentId, "attachmentId") }
          : { sealedAttachments: Array.isArray(input.sealedAttachments)
              ? input.sealedAttachments as Record<string, unknown>[] : undefined,
              attachmentOwnerUserId: bounded(
                input.actorUserId ?? input.authorityRootUserId ?? actor.id,
                "attachmentOwnerUserId",
              ) }),
      });
    } catch (error) {
      if (
        !explicitExpectedVersion &&
        error instanceof MessageAuthorityError &&
        error.code === "message_version_conflict" &&
        attempt + 1 < maxAttempts
      ) {
        continue;
      }
      throw error;
    }
  }
  throw new MessageAuthorityError("message_version_conflict", 409, "Message version changed");
}

export type PostgresDocumentPatchPlannedOperation = Exclude<
  ChunkMutationOp,
  { readonly kind: "append" }
>;

export interface PostgresApplyDocumentPatchBatchInput {
  readonly commandId?: string;
  readonly channelId: string;
  readonly operations: readonly PostgresDocumentPatchPlannedOperation[];
  readonly actorSnapshot?: Record<string, unknown>;
  readonly principal: AuthorityPrincipal;
  readonly expectedContentRevision?: number;
  readonly settledClearProofOpIds?: readonly string[];
  readonly forceRecordBlockRevision?: boolean;
  readonly launch?: boolean;
  readonly invocationSelections?: unknown;
}

interface PreparedPatchCandidateEntry {
  readonly candidate: Record<string, unknown>;
  readonly stored?: ReturnType<typeof postgresPreparedMessage>;
  readonly previousBody?: string;
}

async function prepareDocumentPatchOperations(
  env: Env,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly actor: MessagePrincipal;
    readonly operations: readonly PostgresDocumentPatchPlannedOperation[];
    readonly actorSnapshot?: Record<string, unknown>;
    readonly forceRecordBlockRevision?: boolean;
    readonly launch?: boolean;
    readonly invocationSelections?: unknown;
    readonly loadCandidate: (
      messageId: string,
      family: "edit-message" | "block-undo" | "recall-message",
    ) => Promise<Record<string, unknown>>;
    readonly loadCandidates?: (
      entries: readonly { messageId: string; family: "edit-message" | "block-undo" | "recall-message" }[],
    ) => Promise<Map<string, Record<string, unknown>>>;
  },
): Promise<{
  readonly preparedOps: PostgresDocumentPatchOperation[];
  readonly candidateByMessageId: Map<string, PreparedPatchCandidateEntry>;
}> {
  const { spaceId, channelId, actor, actorSnapshot, forceRecordBlockRevision } = input;
  const preparedOps: PostgresDocumentPatchOperation[] = [];
  const candidateByMessageId = new Map<string, PreparedPatchCandidateEntry>();
  const normalizedTargets = input.operations.map((op) => ({
    op,
    messageId: bounded(op.chunkId, "messageId"),
    family: (op.kind === "edit"
      ? "edit-message"
      : op.kind === "restore"
        ? "block-undo"
        : "recall-message") as "edit-message" | "block-undo" | "recall-message",
  }));
  const preloadedCandidates = input.loadCandidates
    ? await input.loadCandidates(normalizedTargets.map(({ messageId, family }) => ({ messageId, family })))
    : undefined;

  for (const { op, messageId, family } of normalizedTargets) {
    const candidate = preloadedCandidates?.get(messageId) ?? await input.loadCandidate(messageId, family);
    const expectedEntityVersion = Number(candidate.entityVersion);
    if (op.kind === "edit") {
      const preparedEdit = await prepareEditedCandidate(env, {
        spaceId, channelId, messageId, actor, candidate, expectedEntityVersion,
        family: "edit-message",
        incomingBody: op.nextBody,
        baseBody: op.previousBody,
        ...(actorSnapshot ? { actorSnapshot } : {}),
      });
      const bodyChanged = preparedEdit.body !== preparedEdit.bundle.body;
      const editInvocationSelections =
        input.operations.length === 1 &&
        input.invocationSelections !== undefined &&
        preparedEdit.body === preparedEdit.incomingBody
          ? input.invocationSelections
          : undefined;
      const launchOnEdit =
        actor.kind === "user" &&
        input.launch !== false &&
        (
          (bodyChanged && addedSummonTexts(preparedEdit.bundle.body, preparedEdit.body).length > 0) ||
          editInvocationSelections !== undefined
        );
      preparedOps.push({
        kind: "edit",
        messageId,
        expectedEntityVersion,
        editedAt: preparedEdit.editedAt,
        prepared: preparedEdit.stored,
        recordBlockRevision: forceRecordBlockRevision === true || preparedEdit.recordBlockRevision,
        previousBody: preparedEdit.bundle.body,
        nextBody: preparedEdit.body,
        ...(op.nextAttachments !== undefined ? { nextAttachments: op.nextAttachments } : {}),
        // Record catch-up wake scope for every body edit regardless of whether
        // the edit also introduces a new-instance summon: push and launch are independent.
        wakeMentionScope: !bodyChanged ? null : canonicalEditWakeMentionScope(
          effectiveEditMentionScope({ body: preparedEdit.body, from: { kind: candidate.senderKind } }, preparedEdit.bundle.body),
        ),
        ...(preparedEdit.editedBy ? { editedBy: preparedEdit.editedBy } : {}),
        ...(launchOnEdit ? { launch: true } : {}),
        ...(launchOnEdit && editInvocationSelections !== undefined ? { invocationSelections: editInvocationSelections } : {}),
      });
      candidateByMessageId.set(messageId, {
        candidate,
        stored: preparedEdit.stored,
        previousBody: preparedEdit.bundle.body,
      });
    } else if (op.kind === "restore") {
      const restoredAt = new Date().toISOString();
      const fallbackSender = (candidate.from && typeof candidate.from === "object" && !Array.isArray(candidate.from))
        ? (candidate.from as Record<string, unknown>)
        : (actorSnapshot ?? XMATRIX_MESSAGE_SENDER_SNAPSHOT);
      const preparedRecord = await prepareRelayV2MessageRecord({
        messageId,
        channelId,
        timelineSequence: Number(candidate.sequence),
        senderKind: String(candidate.senderKind ?? actor.kind),
        senderId: String(candidate.senderId ?? actor.id),
        messageKind: String(candidate.messageKind ?? "xmatrix.message.text"),
        payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
        entityVersion: expectedEntityVersion + 1,
        sentAt: String(candidate.sentAt ?? restoredAt),
        editedAt: restoredAt,
        body: op.nextBody,
        senderSnapshot: fallbackSender,
      });
      const stored = postgresPreparedMessage(preparedRecord);
      preparedOps.push({
        kind: "restore",
        messageId,
        expectedEntityVersion,
        editedAt: restoredAt,
        prepared: stored,
        transactionClearProofOpId: op.transactionClearProofOpId,
        recordBlockRevision: forceRecordBlockRevision === true || isBlockRevisionsEnabled(env, spaceId),
        previousBody: null,
        nextBody: op.nextBody,
        ...(op.nextAttachments !== undefined ? { nextAttachments: op.nextAttachments } : {}),
      });
      candidateByMessageId.set(messageId, {
        candidate,
        stored,
        previousBody: "",
      });
    } else {
      if (op.expectedEntityVersion !== undefined && op.expectedEntityVersion !== expectedEntityVersion) {
        throw new MessageAuthorityError("message_version_conflict", 409, "Message version changed");
      }
      const preparedRecall = prepareTombstoneCandidate(env, spaceId, actor, candidate, messageId);
      let recallPreviousBody = preparedRecall.previousBody;
      if (!recallPreviousBody && typeof candidate.payloadBundleBase64 === "string" && candidate.payloadBundleBase64) {
        try {
          recallPreviousBody = decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(candidate.payloadBundleBase64)).body;
        } catch {
          recallPreviousBody = null;
        }
      }
      const recordRev = forceRecordBlockRevision === true || preparedRecall.recordBlockRevision;
      preparedOps.push({
        kind: "recall",
        messageId,
        expectedEntityVersion,
        ...(preparedRecall.escalatedAuthorOnly ? { escalatedAuthorOnly: true } : {}),
        redactedContentHash: REDACTED_CONTENT_HASH,
        ...(op.clearAttachments === true ? { clearAttachments: true } : {}),
        recordBlockRevision: recordRev,
        ...(recordRev && recallPreviousBody !== undefined ? { previousBody: recallPreviousBody } : {}),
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
    readonly requestId: string;
    readonly commandId: string;
    readonly requestDigest: string;
    readonly spaceId: string;
    readonly channelId: string;
    readonly actor: MessagePrincipal;
    readonly messages: PostgresMessageRepository;
    readonly authorityDatabase?: AuthorityDatabase;
  },
  input: PostgresApplyDocumentPatchBatchInput,
): Promise<Record<string, unknown>> {
  const { commandId, requestDigest, spaceId, channelId, actor, messages } = context;
  const actorSnapshot = input.actorSnapshot && typeof input.actorSnapshot === "object" &&
      !Array.isArray(input.actorSnapshot)
    ? input.actorSnapshot
    : undefined;

  const { preparedOps, candidateByMessageId } = await prepareDocumentPatchOperations(env, {
    spaceId,
    channelId,
    actor,
    operations: input.operations,
    ...(actorSnapshot ? { actorSnapshot } : {}),
    forceRecordBlockRevision: input.forceRecordBlockRevision,
    ...(input.launch !== undefined ? { launch: input.launch } : {}),
    ...(input.invocationSelections !== undefined ? { invocationSelections: input.invocationSelections } : {}),
    loadCandidate: (messageId, family) =>
      messages.mutationCandidateInTx(transaction, {
        spaceId, channelId, messageId, principal: actor, family, lock: true, includeDeleted: false,
      }),
    ...(typeof messages.mutationCandidatesInTx === "function"
      ? {
          loadCandidates: (entries) =>
            messages.mutationCandidatesInTx(transaction, {
              spaceId, channelId, entries, principal: actor, lock: true,
            }),
        }
      : {}),
  });

  const committed = await messages.applyDocumentPatchBatchInTx(transaction, {
    commandId,
    requestDigest,
    spaceId,
    channelId,
    principal: actor,
    operations: preparedOps,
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
      const editedMessage: Record<string, unknown> = {
        ...postgresProductMessage({
          ...entry.candidate,
          recalledAt: null,
          payloadBundleBase64: entry.stored.payloadBundleBase64,
          bodyHash: entry.stored.bodyHash,
          senderSnapshotDigest: entry.stored.senderSnapshotDigest,
          recordDigest: entry.stored.recordDigest,
          editedAt: opResult.editedAt,
        }),
        entityVersion: opResult.entityVersion,
        ...(Array.isArray(opResult.attachments) ? { attachments: opResult.attachments } : {}),
      };
      editedMessages.push({ message: editedMessage, previousBody: entry.previousBody ?? "" });
    } else if (opResult.kind === "recall") {
      tombstoneMessages.push(buildTombstoneProductMessage(entry.candidate, {
        messageId,
        channelId,
        sequence: opResult.sequence,
        entityVersion: opResult.entityVersion,
        kind: "recall",
        recalledAt: opResult.recalledAt,
      }));
    }
  }
  await hydrateInlineChannelMediaAttachments(
    {
      inlineChannelMediaSizes: ({ spaceId: sid, channelId: cid, contentHashes }) =>
        messages.inlineChannelMediaSizesInTx(transaction, { spaceId: sid, channelId: cid, contentHashes }),
    },
    {
      requestId: context.requestId,
      spaceId,
      channelId,
      messages: editedMessages.map((entry) => entry.message),
    },
  );
  return {
    ...receipt,
    fanoutSpaceId: spaceId,
    editedMessages,
    tombstoneMessages,
    ...(liveRouting !== undefined ? { liveRouting } : {}),
  };
}

function movedProductUpdate(
  row: unknown,
  actorSnapshot: Record<string, unknown> | undefined,
  afterMessageId?: string,
): Record<string, unknown> | undefined {
  if (!row || typeof row !== "object" || Array.isArray(row)) return undefined;
  const recordRow = row as Record<string, unknown>;
  const product = postgresProductMessage(recordRow);
  const { afterMessageId: _staleAfter, ...rest } = product;
  return {
    ...rest,
    entityVersion: recordRow.entityVersion,
    ...(afterMessageId ? { afterMessageId } : {}),
    ...(actorSnapshot ? { movedBy: actorSnapshot } : {}),
  };
}

export async function postgresMessageMove(
  env: Env,
  kind: "move-message" | "revert-message-move",
  input: Record<string, unknown>,
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const ctx = await postgresMessageCommandContextFromInput(env, input, "message-move", dependencies);
  const messageId = bounded(input.messageId, "messageId");
  const actorSnapshot = input.actorSnapshot && typeof input.actorSnapshot === "object" &&
      !Array.isArray(input.actorSnapshot)
    ? input.actorSnapshot as Record<string, unknown>
    : undefined;
  const expectedEntityVersion =
    typeof input.expectedEntityVersion === "number" &&
    Number.isSafeInteger(input.expectedEntityVersion) &&
    input.expectedEntityVersion >= 1
      ? input.expectedEntityVersion
      : undefined;
  const requestDigest = await sha256Hex(canonicalJson(JSON.parse(JSON.stringify({
    kind,
    channelId: ctx.channelId,
    messageId,
    principal: ctx.actor,
    ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}),
    ...(typeof input.afterMessageId === "string" ? { afterMessageId: input.afterMessageId } : {}),
    ...(typeof input.underMessageId === "string" ? { underMessageId: input.underMessageId } : {}),
  }))));
  const moveScope = {
    requestId: ctx.requestId, commandId: ctx.commandId, requestDigest,
    spaceId: ctx.spaceId, channelId: ctx.channelId, messageId,
    principal: ctx.actor, actorSnapshot,
    ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}),
  };
  const committed = kind === "move-message"
    ? await ctx.messages.moveMessage({
        ...moveScope,
        ...(typeof input.afterMessageId === "string" ? { afterMessageId: input.afterMessageId } : {}),
        ...(typeof input.underMessageId === "string" ? { underMessageId: input.underMessageId } : {}),
      })
    : await ctx.messages.revertMessageMove(moveScope);
  const { movedRow, movedChildRows, ...receipt } = committed;
  const afterMessageId = typeof committed.afterMessageId === "string" ? committed.afterMessageId : undefined;
  const movedMessage = movedProductUpdate(movedRow, actorSnapshot, afterMessageId);
  const movedChildren = Array.isArray(movedChildRows)
    ? movedChildRows
        .map((child) => movedProductUpdate(child, actorSnapshot))
        .filter((entry): entry is Record<string, unknown> => Boolean(entry))
    : [];
  return {
    ...receipt,
    ...(movedMessage ? { movedMessage } : {}),
    ...(movedChildren.length > 0 ? { movedChildren } : {}),
  };
}

export async function postgresMessageMoves(
  env: Env,
  input: {
    channelId: string;
    messageId: string;
    principal: AuthorityPrincipal;
    limit?: number;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const { requestId, channelId, spaceId, actor, messages } =
    await postgresMessageQueryContextFromDependencies(
      env, { channelId: input.channelId, principal: input.principal }, "message-moves", dependencies,
    );
  const moves = await messages.listMessageMoves({
    requestId, spaceId, channelId, messageId: bounded(input.messageId, "messageId"),
    principal: actor,
    ...(input.limit !== undefined ? { limit: input.limit } : {}),
  });
  return { channelId, messageId: input.messageId, moves };
}

/**
 * Update an already-persisted `work` activity entry in place as the Run records
 * new steps/diffs or finishes the work stretch. Returns `null` when the entry
 * does not exist yet so the caller appends it instead; returns `{ unchanged: true }`
 * when the stored entry is already finalized or ahead of a replayed checkpoint.
 */
async function updateEditableRelayMessage<TPlan extends {
  unchanged?: boolean;
  body?: string;
  residual?: Record<string, unknown>;
  digestPayload?: Record<string, unknown>;
}>(
  env: Env,
  input: {
    commandId?: string;
    channelId: string;
    messageId: string;
    principal: AuthorityPrincipal;
    family: MessageEditFamily;
    bumpContentRevision?: boolean;
    validateCandidate: (candidate: Record<string, unknown>) => void;
    plan: (bundle: ReturnType<typeof decodeRelayV2MessagePayloadBundle>) => TPlan;
  },
  dependencies: PostgresMessageDependencies,
): Promise<{
  plan: TPlan;
  unchanged: boolean;
  receipt: Record<string, unknown>;
  editedMessage?: Record<string, unknown>;
} | null> {
  const { commandId, actor, requestId, channelId, spaceId, messages } =
    await postgresMessageCommandContextFromInput(env, input, input.family, dependencies);
  const messageId = bounded(input.messageId, "messageId");
  let candidate: Record<string, unknown>;
  try {
    candidate = await messages.mutationCandidate({
      requestId, spaceId, channelId, messageId, principal: actor, family: input.family,
    });
  } catch (error) {
    if (error instanceof MessageAuthorityError && error.code === "message_not_found") {
      return null;
    }
    throw error;
  }
  input.validateCandidate(candidate);
  const bundle = decodeLocalPayloadBundle(candidate);
  const sequence = Number(candidate.sequence);
  const expectedEntityVersion = Number(candidate.entityVersion);
  const plan = input.plan(bundle);
  if (plan.unchanged) {
    return {
      plan,
      unchanged: true,
      receipt: { messageId, channelId, sequence, entityVersion: expectedEntityVersion, unchanged: true },
    };
  }
  const editedAt = new Date().toISOString();
  const prepared = await prepareUpdatedRelayRecord(candidate, {
    messageId, channelId, expectedEntityVersion, editedAt,
    body: plan.body ?? "",
    senderSnapshot: bundle.senderSnapshot,
    residual: plan.residual,
  });
  const stored = postgresPreparedMessage(prepared);
  const requestDigest = await sha256Hex(canonicalJson(JSON.parse(JSON.stringify({
    family: input.family, messageId, ...plan.digestPayload,
  }))));
  const receipt = await messages.updatePrepared({
    requestId, commandId, requestDigest, spaceId, channelId, messageId,
    expectedEntityVersion, principal: actor, editedAt, prepared: stored, family: input.family,
    // Activity/live-status blocks are status counters, never block revision history (design §2.5).
    recordBlockRevision: false,
    ...(input.bumpContentRevision === false ? { bumpContentRevision: false } : {}),
  });
  return {
    plan,
    // Replaying a mutation can return an older receipt after other edits.
    unchanged: Number(receipt.entityVersion) <= expectedEntityVersion,
    receipt,
    editedMessage: {
      ...postgresProductMessage({
        ...candidate, payloadBundleBase64: stored.payloadBundleBase64, bodyHash: stored.bodyHash,
        senderSnapshotDigest: stored.senderSnapshotDigest, recordDigest: stored.recordDigest,
        editedAt: receipt.editedAt,
      }),
      entityVersion: receipt.entityVersion,
    },
  };
}

async function updateRelayMessageReceipt(
  env: Env,
  input: Parameters<typeof updateEditableRelayMessage>[1],
  dependencies: PostgresMessageDependencies,
): Promise<Record<string, unknown> | null> {
  const updated = await updateEditableRelayMessage(env, input, dependencies);
  if (!updated) return null;
  if (updated.unchanged) return updated.receipt;
  return { ...updated.receipt, editedMessage: updated.editedMessage };
}

export async function postgresMessageUpdateWorkActivity(
  env: Env,
  input: {
    commandId?: string;
    channelId: string;
    messageId: string;
    principal: AuthorityPrincipal;
    activity: Extract<ChannelActivity, { kind: "work" }>;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown> | null> {
  return updateRelayMessageReceipt(env, {
    ...input,
    family: "work-activity-update",
    // Ephemeral in-progress checkpoints already stream live over WS; only finalizing
    // bumps content_revision so daemon/web history caches do not full-walk on every checkpoint.
    bumpContentRevision: input.activity.inProgress !== true,
    validateCandidate(candidate) {
      if (candidate.messageKind !== CHANNEL_ACTIVITY_MESSAGE_KIND || candidate.recalledAt) {
        throw new MessageAuthorityError("message_not_editable", 409, "Message is not an editable work activity");
      }
    },
    plan(bundle) {
      const existing = channelActivityOf(bundle.residual?.appMetadata);
      if (existing?.kind !== "work") {
        throw new MessageAuthorityError("message_not_editable", 409, "Message is not a work activity");
      }
      const nextActivity = input.activity;
      if (!existing.inProgress ||
          (nextActivity.inProgress && nextActivity.steps.length < existing.steps.length) ||
          canonicalJson(existing) === canonicalJson(nextActivity)) {
        return { unchanged: true };
      }
      return {
        unchanged: false,
        body: channelActivityLine(nextActivity),
        residual: {
          ...(Object.prototype.hasOwnProperty.call(bundle, "residual") ? bundle.residual : {}),
          appMetadata: { xmatrixProvenance: CHANNEL_ACTIVITY_PROVENANCE, xmatrixActivity: nextActivity },
        },
        digestPayload: { activity: nextActivity },
      };
    },
  }, dependencies);
}

export async function postgresMessageUpdateSystemNotice(
  env: Env,
  input: {
    commandId?: string;
    channelId: string;
    messageId: string;
    principal: AuthorityPrincipal;
    source: string;
    instanceId: string;
    body: string;
    appMetadata: Record<string, unknown>;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown> | null> {
  return updateRelayMessageReceipt(env, {
    ...input,
    family: "system-notice-update",
    bumpContentRevision: false,
    validateCandidate(candidate) {
      if (candidate.messageKind !== "xmatrix.system.runtime-failure" || candidate.recalledAt) {
        throw new MessageAuthorityError("message_not_editable", 409, "Message is not an editable system notice");
      }
    },
    plan(bundle) {
      const existingMeta = bundle.residual?.appMetadata;
      const meta = existingMeta && typeof existingMeta === "object" && !Array.isArray(existingMeta)
        ? existingMeta as Record<string, unknown>
        : undefined;
      if (meta?.source !== input.source || meta?.instanceId !== input.instanceId) {
        throw new MessageAuthorityError("message_not_editable", 409, "System notice does not match target instance");
      }
      const nextAppMetadata = {
        ...meta,
        xmatrixProvenance: "system_fact",
        xmatrixSystemNotice: true,
        ...input.appMetadata,
      };
      if (bundle.body === input.body && canonicalJson(meta) === canonicalJson(nextAppMetadata)) {
        return { unchanged: true };
      }
      return {
        unchanged: false,
        body: input.body,
        residual: {
          ...(Object.prototype.hasOwnProperty.call(bundle, "residual") ? bundle.residual : {}),
          appMetadata: nextAppMetadata,
        },
        digestPayload: { body: input.body, appMetadata: nextAppMetadata },
      };
    },
  }, dependencies);
}

export interface ChannelEvaluationTraceUpsertInput {
  readonly commandId?: string;
  readonly channelId: string;
  readonly evaluationId: string;
  readonly subjectBlockId?: string | null;
  readonly actorInstanceId: string;
  readonly actorName: string;
  readonly principal: AuthorityPrincipal;
  readonly turn: {
    readonly turnId: string;
    readonly startedAt: string;
    readonly endedAt: string;
    readonly steps: readonly WorkActivityStep[];
    readonly inProgress?: true;
  };
}

async function withEvaluationTraceContext<T>(
  env: Env,
  input: { readonly channelId: string; readonly principal: AuthorityPrincipal; readonly requestId: string },
  dependencies: PostgresMessageDependencies,
  work: (ctx: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
    readonly principal: MessagePrincipal;
    readonly repo: PostgresBlockEvaluationTraceRepository;
  }) => Promise<T>,
): Promise<T> {
  const actor = principal(input.principal);
  const { authorityDatabase, channelId, spaceId } = await postgresMessageContext(
    env,
    input.channelId,
    input.requestId,
    dependencies.database ?? database(env),
    dependencies.requestScoped === true,
  );
  return work({
    requestId: input.requestId,
    spaceId,
    channelId,
    principal: actor,
    repo: new PostgresBlockEvaluationTraceRepository(authorityDatabase),
  });
}

/**
 * Atomically upsert and Monoid-fold an Agent execution work trace into
 * `data.block_evaluation_traces` (outside `data.messages`, zero sequence usage).
 */
export async function postgresUpsertChannelEvaluationTrace(
  env: Env,
  input: ChannelEvaluationTraceUpsertInput,
  dependencies: PostgresMessageDependencies = {},
): Promise<UpsertBlockEvaluationTraceResult> {
  const requestId = `eval-trace-upsert:${input.commandId ?? crypto.randomUUID()}`.slice(0, 200);
  return withEvaluationTraceContext(env, { ...input, requestId }, dependencies, ({ repo, ...base }) =>
    repo.upsert({
      ...base,
      evaluationId: bounded(input.evaluationId, "evaluationId"),
      subjectBlockId: input.subjectBlockId ?? null,
      actorInstanceId: bounded(input.actorInstanceId, "actorInstanceId"),
      actorName: bounded(input.actorName, "actorName", 200),
      turn: input.turn,
    }),
  );
}

/**
 * Settle any still-`running` evaluation traces owned by `actorInstanceId` in
 * this Channel (e.g. when the Run finishes cleanly into idle or disconnects).
 */
export async function postgresSettleChannelEvaluationTracesForInstance(
  env: Env,
  input: {
    readonly commandId?: string;
    readonly channelId: string;
    readonly actorInstanceId: string;
    readonly principal: AuthorityPrincipal;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<BlockEvaluationTraceRecord[]> {
  const requestId = `eval-trace-settle:${input.commandId ?? crypto.randomUUID()}`.slice(0, 200);
  return withEvaluationTraceContext(env, { ...input, requestId }, dependencies, ({ repo, ...base }) =>
    repo.settleRunningForInstance({
      ...base,
      actorInstanceId: bounded(input.actorInstanceId, "actorInstanceId"),
    }),
  );
}

/**
 * List block-level evaluation traces for a Channel under shared read capability.
 */
export async function postgresListChannelEvaluationTraces(
  env: Env,
  input: {
    channelId: string;
    principal: AuthorityPrincipal;
    limit?: number;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<BlockEvaluationTraceRecord[]> {
  const { value } = await runChannelReadWithCachedRoute(
    env,
    input,
    "eval-trace-list",
    dependencies,
    ({ authorityDatabase, requestId, channelId, actor, route }) =>
      new PostgresBlockEvaluationTraceRepository(authorityDatabase).list({
        requestId,
        spaceId: route.spaceId,
        channelId,
        principal: actor,
        placement: {
          spaceId: route.spaceId,
          shardId: route.placement.shardId,
          placementEpoch: route.placement.placementEpoch,
        },
        limit: input.limit,
      }),
  );
  return value;
}

/**
 * Update an existing GitHub fact block (`author_kind = 'app'`, `author_id = 'github'`)
 * in place: reads its stored metadata, invokes `merge`, and writes the updated body and
 * `appMetadata` under optimistic version concurrency. Returns `null` when the block does
 * not exist yet so the caller appends it instead.
 */
/**
 * Atomically read and update an existing app-authored fact block in place
 * (GitHub PR/CI/Workflow, Vercel deployments, Sentry issues/alerts, Stripe
 * objects, App Store Connect commerce states).
 */
export async function postgresMessageUpdateAppFact<TMerge extends {
  body: string;
  appMetadata: Record<string, unknown>;
  unchanged?: boolean;
}>(
  env: Env,
  input: {
    commandId: string;
    channelId: string;
    messageId: string;
    appAuthorId?: string;
    xmatrixAuthor?: true;
    principal: AuthorityPrincipal;
    merge: (existingMetadata: Record<string, unknown> | undefined) => TMerge;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<{
  outcome: TMerge;
  unchanged: boolean;
  editedMessage?: Record<string, unknown>;
  receipt: Record<string, unknown>;
} | null> {
  const isXmatrixAuthor = input.xmatrixAuthor === true;
  const expectedAppAuthorId = input.appAuthorId ?? "github";
  const updated = await updateEditableRelayMessage(env, {
    ...input,
    family: !isXmatrixAuthor && expectedAppAuthorId === "github" ? "github-fact-update" : "app-fact-update",
    validateCandidate(candidate) {
      if (isXmatrixAuthor) {
        if (candidate.senderKind !== "system" || candidate.senderId !== XMATRIX_SYSTEM_AUTHOR_ID || candidate.recalledAt) {
          throw new MessageAuthorityError("message_not_editable", 409, "Message is not an editable xMatrix fact block");
        }
        return;
      }
      if (candidate.senderKind !== "app" || candidate.senderId !== expectedAppAuthorId || candidate.recalledAt) {
        throw new MessageAuthorityError("message_not_editable", 409, `Message is not an editable ${expectedAppAuthorId} fact block`);
      }
    },
    plan(bundle) {
      const existingMetadata = bundle.residual?.appMetadata && typeof bundle.residual.appMetadata === "object" &&
        !Array.isArray(bundle.residual.appMetadata)
        ? bundle.residual.appMetadata as Record<string, unknown>
        : undefined;
      const outcome = input.merge(existingMetadata);
      if (outcome.unchanged) {
        return { unchanged: true, outcome };
      }
      const nextAppMetadata = {
        ...existingMetadata,
        ...outcome.appMetadata,
      };
      if (!isXmatrixAuthor && !hasValidAppMessagePresentation(nextAppMetadata)) {
        throw new MessageAuthorityError(
          "invalid_app_message_presentation",
          400,
          "App-authored fact updates must preserve a structured presentation",
        );
      }
      return {
        unchanged: false,
        outcome,
        body: outcome.body,
        residual: {
          ...(Object.prototype.hasOwnProperty.call(bundle, "residual") ? bundle.residual : {}),
          appMetadata: nextAppMetadata,
        },
        digestPayload: { body: outcome.body, appMetadata: outcome.appMetadata },
      };
    },
  }, dependencies);
  if (!updated) return null;
  return {
    outcome: updated.plan.outcome,
    unchanged: updated.unchanged,
    receipt: updated.receipt,
    ...(updated.editedMessage ? { editedMessage: updated.editedMessage } : {}),
  };
}

/**
 * Record the Hub's own judgment about a message as a `system` annotation in a
 * reserved namespace. Not reachable from any public route.
 */
export async function postgresMessageSystemAnnotation(
  env: Env,
  input: {
    channelId: string;
    spaceId?: string;
    messageId: string;
    namespace: string;
    annotationId: string;
    payload: Record<string, unknown>;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown> | null> {
  return postgresMessagePatchSystemAnnotation(env, {
    channelId: input.channelId,
    ...(input.spaceId ? { spaceId: input.spaceId } : {}),
    messageId: input.messageId,
    namespace: input.namespace,
    annotationId: input.annotationId,
    transform: () => input.payload,
  }, dependencies);
}

export async function postgresMessagePatchSystemAnnotation(
  env: Env,
  input: {
    channelId: string;
    spaceId?: string;
    messageId: string;
    namespace: string;
    annotationId: string;
    transform: (previousPayload: Record<string, unknown> | undefined) => Record<string, unknown> | null;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown> | null> {
  const requestId = `message-system-annotation:${crypto.randomUUID()}`;
  const { channelId, spaceId, messages } = await postgresMessageContext(
    env, input.channelId, requestId, dependencies.database ?? database(env),
    dependencies.requestScoped === true, input.spaceId,
  );
  const annotation = await messages.patchSystemAnnotation({
    requestId, spaceId, channelId,
    messageId: input.messageId,
    namespace: input.namespace,
    annotationId: input.annotationId,
    transform: input.transform,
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

/** Decode the locked card. Only its Run snapshot may address the harness. */
function questionnaireRoute(encoded: string | null, fromLedger: boolean) {
  if (!encoded) return undefined;
  const payload = decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(encoded));
  const metadata = plainRecord(relayV2MessageRichFieldsFromBundle(payload).appMetadata);
  if (metadata?.kind !== HARNESS_QUESTIONNAIRE_KIND) return undefined;
  // Only the Norn ledger can establish who currently holds a delegated card.
  if (metadata.nornRequest && !fromLedger) return undefined;
  const trimmed = (value: unknown) => typeof value === "string" ? value.trim() : "";
  const targetInstanceId = trimmed(plainRecord(payload?.senderSnapshot)?.instanceId);
  const requestKey = trimmed(metadata.requestKey) || trimmed(metadata.toolUseId);
  return targetInstanceId && requestKey ? { targetInstanceId, requestKey } : undefined;
}

/** Bind the person or the Hub's own harness ledger to the locked card. */
export async function postgresSettleQuestionnaire(
  env: Env,
  input: {
    channelId: string;
    messageId: string;
  } & ({
    settlement: QuestionnaireState & { state: "cancelled" };
    askedByInstanceId: string;
  } | ({
    settlement: { state: "answered"; answers: Record<string, string[]> };
  } & ({ participant: AuthorityPrincipal } | { harnessProgramId: string }))),
  dependencies: PostgresMessageDependencies = {},
) {
  if ("harnessProgramId" in input && input.harnessProgramId !== harnessProgramId(input.messageId)) return null;
  const { requestId, channelId, spaceId, messages } = await postgresMessageBackgroundContext(
    env, input.channelId, "message-questionnaire-settle", dependencies);
  return messages.settleQuestionnaire({
    requestId, spaceId, channelId,
    messageId: input.messageId,
    settlement: input.settlement,
    ...("askedByInstanceId" in input ? { askedByInstanceId: input.askedByInstanceId } : {
      answerRoute: (payload: string | null) => questionnaireRoute(payload, "harnessProgramId" in input),
      ...("participant" in input ? { participant: principal(input.participant) } : {}),
    }),
    requestDigest: await sha256Hex(JSON.stringify([input.messageId, input.settlement])),
  });
}

export async function postgresMessageAnnotations(
  env: Env,
  input: {
    channelId: string;
    namespace?: string;
    annotationId?: string;
    messageId?: string;
    afterCreatedAt?: string;
    principal: AuthorityPrincipal;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const { actor, requestId, channelId, spaceId, messages } =
    await postgresMessageQueryContextFromDependencies(
      env, input, "message-annotations", dependencies,
    );
  return messages.listAnnotations({
    requestId, spaceId, channelId, principal: actor,
    namespace: input.namespace,
    annotationId: input.annotationId,
    messageId: input.messageId,
    afterCreatedAt: input.afterCreatedAt,
  });
}

async function postgresMessageBackgroundContext(env: Env, channelId: string,
  operation: string, dependencies: PostgresMessageDependencies) {
  const requestId = `${operation}:${crypto.randomUUID()}`;
  return { requestId, ...await postgresMessageContext(env, channelId, requestId,
    dependencies.database ?? database(env), dependencies.requestScoped === true) };
}

export async function postgresMessageLiveDeliveryRouting(
  env: Env,
  channelId: string,
  messageId: string,
  dependencies: PostgresMessageDependencies = {},
) {
  const context = await postgresMessageBackgroundContext(env, channelId, "message-live-routing", dependencies);
  return context.messages.liveDeliveryRouting({
    requestId: context.requestId,
    spaceId: context.spaceId,
    channelId: context.channelId,
    messageId,
  });
}

export async function postgresMessageLiveRecipientUserIds(
  env: Env,
  channelId: string,
  dependencies: PostgresMessageDependencies = {},
) {
  const context = await postgresMessageBackgroundContext(env, channelId, "message-live-recipients", dependencies);
  return context.messages.liveRecipientUserIds({
    requestId: context.requestId, spaceId: context.spaceId, channelId: context.channelId,
  });
}

/** The Channel's live readers and its Agents as their lists show them, read together. */
export async function postgresMessageLiveAgentPresence(
  env: Env,
  channelId: string,
  dependencies: PostgresMessageDependencies = {},
  instanceIds?: readonly string[],
) {
  const context = await postgresMessageBackgroundContext(env, channelId, "message-live-agent-presence", dependencies);
  return context.messages.liveAgentPresence({
    requestId: context.requestId, spaceId: context.spaceId, channelId: context.channelId,
    ...(instanceIds?.length ? { instanceIds } : {}),
  });
}

/** The Channel's live audience as it stands now: its readers and the owners of its active Runs. */
export async function postgresMessageLiveAudience(
  env: Env,
  channelId: string,
  dependencies: PostgresMessageDependencies = {},
) {
  const context = await postgresMessageBackgroundContext(env, channelId, "message-live-audience", dependencies);
  return context.messages.liveAudience({
    requestId: context.requestId, spaceId: context.spaceId, channelId: context.channelId,
  });
}

export async function postgresMessageRepairSenderSnapshots(
  env: Env,
  input: Record<string, unknown>,
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const repairContext = await postgresMessageCommandContextFromInput(
    env, input, "message-sender-repair", dependencies,
  );
  const { commandId, actor, requestId, channelId, spaceId, messages } = repairContext;
  if (actor.kind !== "user") throw new MessageAuthorityError(
    "invalid_command", 400, "Repair principal is invalid",
  );
  const identity = record(input.identity, "identity");
  const agentId = bounded(identity.agentId, "identity.agentId");
  const agentName = bounded(identity.agentName, "identity.agentName");
  const instanceId = bounded(identity.instanceId, "identity.instanceId");
  const channelInstanceId = bounded(identity.channelInstanceId, "identity.channelInstanceId");
  const ownerUserId = bounded(identity.userId, "identity.userId");
  if (!agentId.startsWith(`agent:${ownerUserId}:`) ||
      !Array.isArray(input.repairs) || input.repairs.length < 1 || input.repairs.length > 64) {
    throw new MessageAuthorityError("invalid_command", 400, "Agent identity repair is invalid");
  }
  const requested = input.repairs.map((entry, index) => {
    const repair = record(entry, `repairs[${index}]`);
    return {
      messageId: bounded(repair.messageId, `repairs[${index}].messageId`),
      expectedRecordDigest: bounded(
        repair.expectedRecordDigest, `repairs[${index}].expectedRecordDigest`,
      ),
    };
  });
  if (new Set(requested.map((entry) => entry.messageId)).size !== requested.length) {
    throw new MessageAuthorityError("invalid_command", 400, "Repair message ids must be unique");
  }
  const instanceLabel = `${agentName}:${channelInstanceId}`;
  const prepared = [];
  for (const repair of requested) {
    const candidate = await messages.senderRepairCandidate({
      requestId, spaceId, channelId, messageId: repair.messageId, principal: actor,
    });
    if (candidate.senderKind !== "agent" || candidate.senderId !== agentId ||
        candidate.recordDigest !== repair.expectedRecordDigest ||
        typeof candidate.payloadBundleBase64 !== "string") {
      throw new MessageAuthorityError(
        "sender_snapshot_repair_conflict", 409,
        "Agent sender repair no longer matches canonical message authority",
      );
    }
    const bundle = decodeRelayV2MessagePayloadBundle(
      base64UrlDecodeBytes(candidate.payloadBundleBase64),
    );
    const existing = bundle.senderSnapshot;
    const compatible = (key: string, expected: string, unknownAllowed = false) => {
      const current = existing[key];
      return current === undefined || current === expected ||
        (unknownAllowed && current === "Unknown agent");
    };
    if (!compatible("identityId", agentId) || !compatible("agentId", agentId) ||
        !compatible("kind", "agent") || !compatible("agentName", agentName, true) ||
        !compatible("name", agentName, true) || !compatible("instanceId", instanceId) ||
        !compatible("channelInstanceId", channelInstanceId) ||
        !compatible("instanceLabel", instanceLabel) || !compatible("label", instanceLabel, true) ||
        !compatible("userId", ownerUserId)) {
      throw new MessageAuthorityError(
        "sender_snapshot_repair_conflict", 409,
        "Agent sender snapshot already carries different identity facts",
      );
    }
    const nextVersion = Number(candidate.entityVersion) + 1;
    const next = await prepareRelayV2MessageRecord({
      messageId: repair.messageId,
      channelId,
      timelineSequence: Number(candidate.sequence),
      senderKind: "agent",
      senderId: agentId,
      messageKind: String(candidate.messageKind),
      payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
      entityVersion: nextVersion,
      sentAt: String(candidate.sentAt),
      ...(candidate.editedAt ? { editedAt: String(candidate.editedAt) } : {}),
      body: bundle.body,
      senderSnapshot: {
        ...existing, identityId: agentId, kind: "agent", agentId, agentName, name: agentName,
        label: instanceLabel, userId: ownerUserId, instanceId, channelInstanceId, instanceLabel,
      },
      ...(Object.prototype.hasOwnProperty.call(bundle, "residual")
        ? { residual: bundle.residual! } : {}),
    });
    prepared.push({
      messageId: repair.messageId,
      expectedEntityVersion: Number(candidate.entityVersion),
      expectedRecordDigest: repair.expectedRecordDigest,
      prepared: postgresPreparedMessage(next),
    });
  }
  const requestDigest = await sha256Hex(canonicalJson({
    commandId, channelId,
    identity: { agentId, agentName, instanceId, channelInstanceId, userId: ownerUserId },
    repairs: requested,
  }));
  return messages.repairSenderSnapshots({
    requestId, commandId, requestDigest, spaceId, channelId, principal: actor,
    agentId, repairedAt: new Date().toISOString(), repairs: prepared,
  });
}

const MESSAGE_SEARCH_RESULT_LIMIT = 80;
const MESSAGE_SEARCH_CANDIDATE_PAGE = 1_000;
const MESSAGE_SEARCH_FIRST_BUDGET = 5_000;
const MESSAGE_SEARCH_RESUME_BUDGET = 20_000;
const MESSAGE_SEARCH_SNIPPET_CHARS = 160;

function searchSnippet(text: string, at: number, length: number): string {
  const half = Math.floor((MESSAGE_SEARCH_SNIPPET_CHARS - length) / 2);
  const start = Math.max(0, at - Math.max(half, 0));
  const end = Math.min(text.length, start + MESSAGE_SEARCH_SNIPPET_CHARS);
  return `${start > 0 ? "…" : ""}${text.slice(start, end).replace(/\s+/g, " ")}${end < text.length ? "…" : ""}`;
}

function searchSenderLabel(snapshot: Record<string, unknown> | undefined): string {
  for (const key of ["label", "name", "agentName"]) {
    const value = snapshot?.[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return "";
}

/**
 * One candidate's hit for a lower-cased needle: body, then an attachment name,
 * then the sender label. An empty needle matches every message (a filter-only
 * search); `agentName` keeps only an Agent's messages sent under that name.
 */
export function matchMessageSearchCandidate(
  candidate: MessageSearchCandidate,
  needle: string,
  agentName?: string,
): MessageSearchHit | null {
  const bundle = candidate.payloadBundleBase64
    ? decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(candidate.payloadBundleBase64))
    : undefined;
  const senderLabel = searchSenderLabel(bundle?.senderSnapshot);
  if (agentName !== undefined && !searchAgentNameMatches(bundle?.senderSnapshot, agentName)) return null;
  const body = bundle?.body ?? candidate.legacyBody ?? "";
  const bodyAt = body.toLocaleLowerCase().indexOf(needle);
  const attachmentName = bodyAt < 0
    ? (candidate.attachmentNames ?? []).find((name) => name.toLocaleLowerCase().includes(needle)) ?? ""
    : "";
  const senderAt = bodyAt < 0 && !attachmentName
    ? senderLabel.toLocaleLowerCase().indexOf(needle) : -1;
  if (bodyAt < 0 && !attachmentName && senderAt < 0) return null;
  const field = bodyAt >= 0 ? "body" : attachmentName ? "attachment" : "sender";
  return {
    kind: "message",
    entityId: candidate.messageId,
    entityVersion: candidate.entityVersion,
    matchTier: "verified_substring",
    field,
    fieldPriority: field === "body" ? 0 : field === "attachment" ? 1 : 2,
    searchRankSeq: candidate.searchRankSequence,
    snippet: bodyAt >= 0 ? searchSnippet(body, bodyAt, needle.length) : attachmentName || searchSnippet(body, 0, 0),
    channelId: candidate.channelId,
    messageId: candidate.messageId,
    timelineSequence: candidate.timelineSequence,
    senderLabel,
    sentAt: candidate.sentAt,
  };
}

/** An Agent's messages carry its name in the sender snapshot; its Instances do not share an author id. */
function searchAgentNameMatches(snapshot: Record<string, unknown> | undefined, agentName: string): boolean {
  const wanted = agentName.toLocaleLowerCase();
  return ["agentName", "name"].some((key) => {
    const value = snapshot?.[key];
    return typeof value === "string" && value.toLocaleLowerCase() === wanted;
  });
}

/**
 * Searches the newest live messages of every Channel the reader may read, in
 * search-rank order, up to a bounded candidate budget. A page that spends its
 * budget before filling its results returns a resume token for the next scan.
 */
export async function postgresMessageSearch(
  env: Env,
  input: {
    spaceId: string; query: string; resumeToken?: string; principal: AuthorityPrincipal;
    /** Only this Channel and its threads. */
    channelId?: string;
    /** Only this author's messages: a person by user id, an Agent by name. */
    from?: { kind: "user"; userId: string } | { kind: "agent"; name: string };
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<MessageSearchPage> {
  const needle = input.query.trim().toLocaleLowerCase();
  // A filter alone is a search: every message in the Channel, or by the author.
  if ((!needle && !input.channelId && !input.from) || needle.length > 200) {
    throw new MessageAuthorityError("invalid_request", 400, "Search query is invalid");
  }
  const agentName = input.from?.kind === "agent" ? input.from.name : undefined;
  const repository = new PostgresMessageRepository(
    dependencies.database ?? database(env), dependencies.requestScoped === true,
  );
  const budget = input.resumeToken ? MESSAGE_SEARCH_RESUME_BUDGET : MESSAGE_SEARCH_FIRST_BUDGET;
  let beforeRank = input.resumeToken;
  let scanned = 0;
  const results: MessageSearchHit[] = [];
  while (scanned < budget && results.length < MESSAGE_SEARCH_RESULT_LIMIT) {
    const requested = Math.min(MESSAGE_SEARCH_CANDIDATE_PAGE, budget - scanned);
    const candidates = await repository.searchCandidates({
      requestId: `message-search:${crypto.randomUUID()}`,
      spaceId: bounded(input.spaceId, "spaceId"),
      principal: principal(input.principal),
      beforeRank,
      ...(input.channelId ? { channelId: input.channelId } : {}),
      ...(input.from ? { authorKind: input.from.kind } : {}),
      ...(input.from?.kind === "user" ? { authorId: input.from.userId } : {}),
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
      if (results.length >= MESSAGE_SEARCH_RESULT_LIMIT) break;
    }
    // A short page reached the oldest readable message: nothing is left to scan.
    if (results.length < MESSAGE_SEARCH_RESULT_LIMIT && candidates.length < requested) {
      return { results, execution: "proven" };
    }
  }
  return { results, execution: "budget_exhausted", ...(beforeRank ? { resumeToken: beforeRank } : {}) };
}

/**
 * Read per-block revision history (`data.block_revisions`) for one block in an
 * authorized Channel (enforcing read access on both viewing Channel and
 * `home_container_id`).
 */
export async function postgresBlockHistory(
  env: Env,
  input: {
    channelId: string;
    blockId: string;
    principal: AuthorityPrincipal;
    limit?: number;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<{
  blockId: string;
  channelId: string;
  homeContainerId: string;
  currentVersion: number;
  recalledAt: string | null;
  revisions: BlockRevisionRecord[];
}> {
  const { actor, requestId, channelId, spaceId, messages } =
    await postgresMessageQueryContextFromDependencies(env, input, "block-history", dependencies);
  if (!isBlockRevisionsEnabled(env, spaceId)) {
    throw new MessageAuthorityError(
      "block_revisions_disabled",
      403,
      "Block revision history is disabled for this Space",
    );
  }
  return messages.listBlockRevisions({
    requestId,
    spaceId,
    channelId,
    blockId: bounded(input.blockId, "blockId"),
    principal: actor,
    ...(input.limit !== undefined ? { limit: input.limit } : {}),
  });
}

/**
 * Authoritatively queries PostgreSQL (`data.document_settled_ops`) for which
 * client recovery operation IDs have already been atomically settled on this
 * Channel block.
 */
export async function postgresListSettledDocumentOpIds(
  env: Env,
  input: {
    channelId: string;
    blockId: string;
    principal: AuthorityPrincipal;
    opIds: readonly string[];
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<{
  blockId: string;
  channelId: string;
  currentVersion: number;
  settledRecoveryOpIds: string[];
}> {
  const db = dependencies.database ?? database(env);
  const { actor, requestId, channelId, spaceId } =
    await postgresMessageQueryContextFromDependencies(env, input, "settled-ops", dependencies);
  const settledOps = new PostgresDocumentSettledOpsRepository(db);
  return settledOps.listSettledDocumentOpIds({
    requestId,
    spaceId,
    channelId,
    blockId: bounded(input.blockId, "blockId"),
    principal: actor,
    opIds: normalizeDocumentRecoveryOpIds(input.opIds),
  });
}

/**
 * Revert one block's content by one step (or to an explicit prior revision)
 * under `home_container_id` write permission and optimistic version fencing
 * (`block_undo_conflict` on concurrent edit).
 */
export async function postgresBlockUndo(
  env: Env,
  input: {
    commandId: string;
    channelId: string;
    blockId: string;
    principal: AuthorityPrincipal;
    targetRevision?: number;
    expectedEntityVersion?: number;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const { commandId, actor, requestId, channelId, spaceId, messages } =
    await postgresMessageCommandContextFromInput(env, input, "block-undo", dependencies);
  if (!isBlockRevisionsEnabled(env, spaceId)) {
    throw new MessageAuthorityError(
      "block_revisions_disabled",
      403,
      "Block revision history is disabled for this Space",
    );
  }
  const blockId = bounded(input.blockId, "blockId");
  const preflight = await messages.readBlockUndoTarget({
    requestId,
    spaceId,
    channelId,
    blockId,
    principal: actor,
    ...(input.targetRevision !== undefined ? { targetRevision: input.targetRevision } : {}),
  });
  if (input.expectedEntityVersion !== undefined &&
      preflight.currentVersion !== Number(input.expectedEntityVersion)) {
    throw new MessageAuthorityError(
      "block_undo_conflict",
      409,
      `Block ${blockId} was concurrently modified (current v${preflight.currentVersion}, expected v${input.expectedEntityVersion})`,
    );
  }
  const target = preflight.targetRevision;
  if (!target) {
    throw new MessageAuthorityError(
      "block_undo_unavailable",
      409,
      input.targetRevision !== undefined
        ? `Revision v${input.targetRevision} is not available for block ${blockId}`
        : `Block ${blockId} has no earlier revision to undo to`,
    );
  }
  if (preflight.currentRevision && target.revision === preflight.currentRevision.revision) {
    throw new MessageAuthorityError(
      "block_undo_unavailable",
      409,
      `Block ${blockId} is already at revision v${target.revision}`,
    );
  }
  if (typeof target.payloadBundleBase64 !== "string" || !target.payloadBundleBase64) {
    throw new MessageAuthorityError(
      "block_revision_unrestorable",
      409,
      `Revision v${target.revision} of block ${blockId} is a redacted tombstone and cannot be restored`,
    );
  }
  const candidate = preflight.candidate;
  const targetBundle = decodeRelayV2MessagePayloadBundle(
    base64UrlDecodeBytes(target.payloadBundleBase64),
  );
  let previousBody: string | null = null;
  if (typeof candidate.payloadBundleBase64 === "string" && candidate.payloadBundleBase64) {
    try {
      previousBody = decodeRelayV2MessagePayloadBundle(
        base64UrlDecodeBytes(candidate.payloadBundleBase64),
      ).body;
    } catch {
      previousBody = null;
    }
  }
  const restoredAt = new Date().toISOString();
  const prepared = await prepareRelayV2MessageRecord({
    messageId: blockId,
    channelId,
    timelineSequence: Number(candidate.sequence),
    senderKind: String(candidate.senderKind),
    senderId: String(candidate.senderId),
    messageKind: String(candidate.messageKind),
    payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
    entityVersion: preflight.currentVersion + 1,
    sentAt: String(candidate.sentAt),
    editedAt: restoredAt,
    body: targetBundle.body,
    senderSnapshot: targetBundle.senderSnapshot,
    ...(targetBundle.residual === undefined ? {} : { residual: targetBundle.residual }),
  });
  const stored = postgresPreparedMessage(prepared);
  const requestDigest = await sha256Hex(canonicalJson({
    family: "block-undo",
    channelId,
    blockId,
    targetRevision: target.revision,
    expectedEntityVersion: preflight.currentVersion,
  }));
  const result = await messages.undoBlockRevision({
    requestId,
    commandId,
    requestDigest,
    spaceId,
    channelId,
    messageId: blockId,
    expectedEntityVersion: preflight.currentVersion,
    principal: actor,
    prepared: stored,
    restoredAt,
    targetRevisionNumber: target.revision,
    previousBody,
    restoredBody: targetBundle.body,
  });
  return {
    ...result,
    fanoutSpaceId: spaceId,
    restoredMessage: {
      ...postgresProductMessage({
        ...candidate,
        payloadBundleBase64: stored.payloadBundleBase64,
        bodyHash: stored.bodyHash,
        senderSnapshotDigest: stored.senderSnapshotDigest,
        recordDigest: stored.recordDigest,
        editedAt: result.editedAt,
        recalledAt: null,
      }),
      entityVersion: result.entityVersion,
    },
  };
}
