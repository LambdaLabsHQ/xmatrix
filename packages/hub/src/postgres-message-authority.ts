import * as mbt from "#mbt/message_authority";
import { shieldJson, shieldText, unshieldText, unshieldValue } from "./mbt-json";
import { LiveDocumentEdits } from "./document-live-edits";
import { hydrateInlineChannelMediaAttachments } from "./inline-channel-media-attachments";
import type { ChunkMutationOp } from "./channel-document-adapter";
import {
  addedSummonTexts, canonicalEditWakeMentionScope, effectiveEditMentionScope,
  shouldResolveDefaultWorkTarget, stripCallerWorkTargetMetadata, workTargetMetadataValue,
} from "./runtime-transport/channel-message-frame";
import { reportPostgresConflict } from "./postgres-conflict-diagnostic";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import { recordMessageSearchFailure } from "./postgres-request-failure";
import {
  DatabaseCommitUnknownError, DatabasePlacementStaleError, ContentControlError, MessageAuthorityError,
  PostgresBlockEvaluationTraceRepository, PostgresDocumentSettledOpsRepository, PostgresMessageRepository,
  PostgresSpaceControlRepository, SpaceControlError, XMATRIX_SYSTEM_AUTHOR_ID,
  DEFAULT_BATCH_TAIL_PER_CHANNEL_MAX_BYTES, DEFAULT_BATCH_TAIL_TOTAL_MAX_BYTES,
  listTargetInlineCommentCandidates, normalizeDocumentRecoveryOpIds, readBatchChannelHistoryTails,
  readChannelDocumentWindows, readChannelEditedMessagesSince, updateInlineCommentAnchorMessage,
  type AppendPostgresMessage, type AuthorityDatabase, type AuthorityDatabaseSession, type BlockRevisionRecord,
  type DatabaseTransaction, type DingTalkEffectAuthority, type MessageEditFamily, type MessageOutlineCandidate,
  type MessagePrincipal, type MessageSearchCandidate, type PostgresDocumentPatchOperation,
  type PostgresMessageAgentRunIdentity, type PostgresMessagePlacement, type PostgresMessageSenderIdentity,
  type SpacePlacement, type UpsertBlockEvaluationTraceResult,
} from "@xmatrix/db";
import type { AppendMessageCommand, AuthorityPrincipal } from "./product-message-command";
import { REDACTED_CONTENT_HASH } from "./product-message-command";
import { blockSessionPgMergeMode, trimOuterChar } from "@xmatrix/core-mbt";
import {
  AGENT_INBOX_INSTRUCTIONS, AGENT_INSTRUCTION_MESSAGE_KINDS, CHANNEL_CONTROL_CONTRACT,
  COLLABORATOR_INSTRUCTION_MESSAGE_KIND, COMMAND_RESULT_ANNOTATION_NAMESPACE,
  MAX_BATCH_FOLD_EXPANDED_HISTORY_LIMIT, MAX_FOLD_EXPANDED_HISTORY_LIMIT, SettledCache,
  activityMessageKind, agentAvatarUrlFromMetadata, agentModelLabel, attachmentKind, channelActivityLine,
  channelActivityOf, commandResultOf, commonAffixLengths, evaluateMessageAdmission, extractAgentInboxWakeSpec,
  harnessProgramId, hasValidAppMessagePresentation, isDismissibleProblemMessageKind,
  isDismissibleProblemNoticeMetadata, isOutlineEligibleChannelBody, isQuestionnaireAnswerMetadata,
  isRetiredPlanActivity, mergePageConverging, mergePageWords, messagePublicationEvidence,
  normalizeAgentPresetRuntime, normalizeBlockFold, parseInlineCommentBlock, plainRecord, questionnaireStateOf,
  selectFoldAwareHistoryWindow, sha256Hex, tombstoneMutationGate, utf8ByteLength, voiceBlockOf, voiceHandoffOf,
  withInlineCommentAnchor, type AgentModelInfo, type BlockEvaluationTraceRecord, type ChannelActivity,
  type ChannelMessage, type ChannelOutlineEntry, type ChannelOutlineResponse, type FoldableHistoryMessageLike,
  type MessageSearchHit, type MessageSearchPage, type QuestionnaireState, type WorkActivityStep,
} from "@xmatrix/protocol";
import { documentPassageTransform } from "@xmatrix/protocol/page-document";
import { XMATRIX_SYSTEM_AVATAR_URL, XMATRIX_SYSTEM_LABEL } from "./xmatrix-system-identity";
import {
  decodeRelayV2MessagePayloadBundle, prepareRelayV2MessageRecord, relayV2MessageRichFieldsFromBundle,
  RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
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
  postgresRetryAfterSeconds, postgresTransactionConflict, retryablePostgresFailure, TRANSACTION_CONFLICT,
} from "./postgres-error-classification";
import {
  logSlowMessageCoordination, recordMessageCoordination, type MessageCoordinationDurations,
} from "./postgres-coordination-observability";
import { POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS } from "./postgres-message-database-policy";
import { isBlockRevisionsEnabled } from "./block-revision-flag";
import type { Env } from "./types";
import { platformAdminSpaceId } from "./admin-platform-access";

export type PostgresMessageDependencies = {
  database?: AuthorityDatabase; recoveryDatabase?: AuthorityDatabase;
  requestScoped?: boolean; isolateCacheKey?: string; placement?: PostgresMessagePlacement;
};
export interface PostgresRequestScope {
  database: AuthorityDatabaseSession; recoveryDatabase: AuthorityDatabase;
  requestScoped: true; isolateCacheKey?: string; close(): Promise<void>;
}
type PostgresMessageQueryInput = { channelId: string; principal: AuthorityPrincipal };

interface AuthorityDecisionWire {
  readonly ok: boolean; readonly code: string; readonly status: number; readonly message: string;
  readonly retryable: boolean; readonly reason?: string; readonly detailsJson?: string; readonly payloadJson: string;
}

function unwrapDecision<T>(decision: AuthorityDecisionWire, shielded = false): T {
  if (!decision.ok) {
    throw new MessageAuthorityError(
      decision.code, decision.status, decision.message, decision.retryable, decision.reason,
      decision.detailsJson ? (unshieldValue(JSON.parse(decision.detailsJson), shielded) as Record<string, unknown>) : undefined,
    );
  }
  return unshieldValue(JSON.parse(decision.payloadJson) as T, shielded);
}

const parseShielded = <T>(rawJson: string, shielded: boolean): T => unshieldValue(JSON.parse(rawJson) as T, shielded);
const callMbtJson = <T>(fn: (json: string) => string, payload: unknown): T => {
  const s = shieldJson(payload);
  return parseShielded<T>(fn(s.json), s.shielded);
};
const callMbtDec = <T>(fn: (json: string) => AuthorityDecisionWire, payload: unknown): T => {
  const s = shieldJson(payload);
  return unwrapDecision<T>(fn(s.json), s.shielded);
};
const isStreamingBlockMetadata = (appMetadata: unknown): boolean =>
  Boolean(plainRecord(appMetadata) && mbt.isStreamingBlockMetadataJson(shieldJson(appMetadata).json));

export function postgresMessageBoundedText(value: unknown, field: string, maximumBytes = 300): string {
  const isStr = typeof value === "string";
  const s = isStr ? shieldText(value) : { text: "", shielded: false };
  return unwrapDecision<string>(mbt.validateBoundedText(s.text, isStr, field, maximumBytes), s.shielded);
}
const bounded = postgresMessageBoundedText;

/** How xMatrix's own messages present their author. */
export const XMATRIX_MESSAGE_SENDER_SNAPSHOT = {
  identityId: `system:${XMATRIX_SYSTEM_AUTHOR_ID}`, kind: "system", userId: "", email: "",
  label: XMATRIX_SYSTEM_LABEL, name: XMATRIX_SYSTEM_LABEL, avatarUrl: XMATRIX_SYSTEM_AVATAR_URL,
};

const principal = (value: unknown): MessagePrincipal => callMbtDec<MessagePrincipal>(mbt.validatePrincipalJson, value);

function importedSenderSnapshot(
  author: NonNullable<AppendMessageCommand["importedAuthor"]>, senderId: string,
): Record<string, unknown> {
  const sa = shieldJson(author), si = shieldText(senderId);
  return unwrapDecision(mbt.buildImportedSenderSnapshotJson(sa.json, si.text), sa.shielded || si.shielded);
}

function resolvedAgentModelLabel(presentation: unknown): string | undefined {
  const p = plainRecord(presentation);
  return typeof p?.model === "string" && Array.isArray(p.models)
    ? agentModelLabel(p.model, p.models as readonly AgentModelInfo[]) : undefined;
}

function postgresSenderSnapshot(
  identity: PostgresMessageSenderIdentity, runIdentity?: PostgresMessageAgentRunIdentity,
): Record<string, unknown> {
  const avatarUrl = identity.kind === "agent"
    ? agentAvatarUrlFromMetadata(identity.metadata, normalizeAgentPresetRuntime(identity.runtime) ?? identity.runtime)
    : undefined;
  const modelLabel = resolvedAgentModelLabel(runIdentity?.presentation);
  const si = shieldJson(identity);
  const sr = runIdentity ? shieldJson(runIdentity) : { json: "", shielded: false };
  const sa = avatarUrl ? shieldText(avatarUrl) : { text: undefined, shielded: false };
  const sm = modelLabel ? shieldText(modelLabel) : { text: undefined, shielded: false };
  return parseShielded(
    mbt.buildPostgresSenderSnapshotJson(si.json, sr.json, sa.text, sm.text),
    si.shielded || sr.shielded || sa.shielded || sm.shielded,
  );
}

function agentSenderPresentation(value: unknown): Record<string, unknown> {
  const sv = shieldJson(value), label = resolvedAgentModelLabel(value);
  const sm = label ? shieldText(label) : { text: undefined, shielded: false };
  return parseShielded(mbt.buildAgentSenderPresentationJson(sv.json, sm.text), sv.shielded || sm.shielded);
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

export function openPostgresMessageRequestScope(
  env: Env, dependencies: { database?: AuthorityDatabase } = {},
): PostgresRequestScope {
  const recoveryDatabase = dependencies.database ?? database(env);
  const requestDatabase = recoveryDatabase.openSession();
  const isolateCacheKey = !dependencies.database
    ? stablePostgresCacheKey(env.RELAY_POSTGRES, env.RELAY_POSTGRES_SHARD_ID) : undefined;
  return {
    database: requestDatabase, recoveryDatabase, requestScoped: true,
    ...(isolateCacheKey ? { isolateCacheKey } : {}), close: () => requestDatabase.close(),
  };
}

export async function withPostgresMessageRequestScope<T>(
  env: Env, operation: (scope: PostgresRequestScope) => Promise<T>,
): Promise<T> {
  const scope = openPostgresMessageRequestScope(env);
  try { return await operation(scope); } finally { await scope.close(); }
}

function configuredShardId(env: Env): string {
  const shardId = env.RELAY_POSTGRES_SHARD_ID?.trim();
  if (!shardId) throw new Error("PostgreSQL message shard identity is unavailable");
  return shardId;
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

async function postgresMessageContext(
  env: Env, channelIdValue: string, requestId: string,
  authorityDatabase = database(env), requestScoped = false, knownSpaceId?: string,
) {
  const channelId = bounded(channelIdValue, "channelId");
  const spaceId = knownSpaceId
    ? bounded(knownSpaceId, "spaceId")
    : await new PostgresSpaceControlRepository(authorityDatabase, configuredShardId(env))
        .resolveChannelSpaceId({ requestId, channelId });
  return { authorityDatabase, channelId, spaceId, messages: new PostgresMessageRepository(authorityDatabase, requestScoped) };
}

async function postgresMessageCommandContextFromDependencies(
  env: Env, channelId: string, input: Record<string, unknown>, operation: string,
  dependencies: PostgresMessageDependencies, knownSpaceId?: string,
) {
  const commandId = bounded(input.commandId, "commandId"), actor = principal(input.principal);
  const requestId = mbt.buildBoundedRequestId(operation, commandId, 200);
  return {
    commandId, actor, requestId,
    ...(await postgresMessageContext(
      env, channelId, requestId, dependencies.database ?? database(env), dependencies.requestScoped === true, knownSpaceId,
    )),
  };
}

const postgresMessageCommandContextFromInput = (
  env: Env, input: Record<string, unknown>, operation: string, dependencies: PostgresMessageDependencies,
) => postgresMessageCommandContextFromDependencies(env, String(input.channelId || ""), input, operation, dependencies);

async function postgresMessageQueryContextFromDependencies(
  env: Env, input: PostgresMessageQueryInput, operation: string, dependencies: PostgresMessageDependencies,
) {
  const actor = principal(input.principal), requestId = `${operation}:${crypto.randomUUID()}`;
  return {
    actor, requestId,
    ...(await postgresMessageContext(
      env, input.channelId, requestId, dependencies.database ?? database(env), dependencies.requestScoped === true,
    )),
  };
}

/**
 * A message operation's failure as its status and public body. HTTP routes
 * answer it as a Response; runtime sockets carry it as a classified failure.
 */
export function postgresMessageFailure(error: unknown): {
  status: number; body: { error: string; code: string; retryable: boolean };
  outage: boolean; reported: boolean; diagnosticId?: string; reason?: string;
} {
  const isAuth = error instanceof MessageAuthorityError, isContent = error instanceof ContentControlError;
  const isSpace = error instanceof SpaceControlError;
  const domainErr = isAuth || isContent || isSpace ? error : undefined;
  const classified = mbt.classifyPostgresMessageFailure(
    isAuth, isContent, isSpace, domainErr !== undefined, domainErr?.status ?? 500, domainErr?.message ?? "",
    domainErr?.code ?? "", domainErr?.retryable === true, isAuth && error.details !== undefined,
    isAuth ? error.reason : undefined, !domainErr && postgresTransactionConflict(error),
    !domainErr && retryablePostgresFailure(error), TRANSACTION_CONFLICT.error, TRANSACTION_CONFLICT.code,
  );
  if (classified.shouldReportConflict) reportPostgresConflict(error);
  const diagnosticId = classified.shouldCaptureDiagnostic
    ? captureServerErrorDiagnostic("postgres.message-authority", error).diagnosticId : undefined;
  return {
    status: classified.status, outage: classified.outage, reported: classified.reported,
    ...(diagnosticId ? { diagnosticId } : {}), ...(classified.reason ? { reason: classified.reason } : {}),
    body: {
      error: classified.error, code: classified.code, retryable: classified.retryable,
      ...(classified.includeDetails && isAuth ? { details: error.details } : {}),
    },
  };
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
  env: Env, channelIdValue: string, commandValue: Record<string, unknown>,
  dependencies: PostgresMessageDependencies & {
    spaceId?: string; agentSendFingerprint?: string; dingtalkEffect?: DingTalkEffectAuthority; importedHistory?: boolean;
  } = {},
): Promise<Record<string, unknown>> {
  const command = commandValue as unknown as AppendMessageCommand & { sealedAttachments?: Record<string, unknown>[] };
  const rawAppMeta = plainRecord(plainRecord(command.residual)?.appMetadata);
  const sentAt = command.sentAt ? new Date(command.sentAt).toISOString() : new Date().toISOString();
  const appAuthorRaw = typeof command.appAuthorId === "string" ? command.appAuthorId.trim() : "";
  const chS = shieldText(channelIdValue), cmdS = shieldJson(commandValue);
  const flagsS = shieldJson({
    isQuestionnaireAnswer: isQuestionnaireAnswerMetadata(command.residual?.appMetadata),
    isAgentInstructionKind: AGENT_INSTRUCTION_MESSAGE_KINDS.some((k) => k === command.messageKind) ||
      command.messageKind === COLLABORATOR_INSTRUCTION_MESSAGE_KIND,
    agentInboxIdPrefix: AGENT_INBOX_INSTRUCTIONS.idPrefix,
    hasAgentInboxWakeSpec: Boolean(extractAgentInboxWakeSpec({ metadata: rawAppMeta })),
    hasAppProvider: Boolean(appAuthorRaw && getAppConnectorProvider(appAuthorRaw)),
    hasValidAppPresentation: hasValidAppMessagePresentation(command.residual?.appMetadata),
    activityMessageKind: activityMessageKind(command.messageKind, command.residual?.appMetadata) ?? "xmatrix.message.text",
    isSentAtValid: Number.isFinite(Date.parse(sentAt)), importedHistory: dependencies.importedHistory === true,
  });
  const pre = unwrapDecision<{
    channelId: string; commandId: string; messageId: string; actor: MessagePrincipal; hasPresentedAuthor: boolean;
    appAuthorId?: string; xmatrixAuthor: boolean; hasImportedAuthor: boolean;
    senderKind: AppendPostgresMessage["senderKind"]; senderId: string; messageKind: string; body: string;
    isSystemFactNotice: boolean; shouldCheckWorkTarget: boolean; replyToMessageId?: string;
    runProof?: AppendPostgresMessage["runProof"];
  }>(mbt.planAppendPreflightJson(chS.text, cmdS.json, flagsS.json), chS.shielded || cmdS.shielded || flagsS.shielded);
  const appendAdmission = evaluateMessageAdmission(pre.body, { isSystemFactNotice: pre.isSystemFactNotice });
  if (appendAdmission.rejectRetiredControl) {
    throw new MessageAuthorityError(
      CHANNEL_CONTROL_CONTRACT.singleMessageWriteBoundary.rejectionCode, 400,
      appendAdmission.notice ?? "Imperative agent control commands are retired", false, appendAdmission.retiredControl,
    );
  }
  const startedAt = performance.now();
  const durations: MessageCoordinationDurations = {
    routeMs: 0, prepareMs: 0, reserveMs: 0, encodeMs: 0, appendMs: 0, confirmMs: 0, totalMs: 0,
  };
  let observedSpaceId: string | undefined;
  try {
    let phaseStartedAt = performance.now();
    const authorityDatabase = dependencies.database ?? database(env);
    const spaceId = dependencies.spaceId
      ? bounded(dependencies.spaceId, "spaceId")
      : await new PostgresSpaceControlRepository(authorityDatabase, configuredShardId(env)).resolveChannelSpaceId({
          requestId: mbt.buildBoundedRequestId("message-space", pre.commandId, 200), channelId: pre.channelId,
        });
    observedSpaceId = spaceId;
    durations.routeMs = performance.now() - phaseStartedAt;
    const messages = new PostgresMessageRepository(authorityDatabase, dependencies.requestScoped === true);
    const sanitizedAppMetadata = stripCallerWorkTargetMetadata(rawAppMeta);
    const resolveWorkTarget = pre.shouldCheckWorkTarget && shouldResolveDefaultWorkTarget({
      body: pre.body, messageId: pre.messageId, messageKind: pre.messageKind,
      senderKind: pre.senderKind, metadata: sanitizedAppMetadata,
    });
    const wtBodyS = resolveWorkTarget ? shieldText(pre.body) : { text: "", shielded: false };
    const workTargetReq = resolveWorkTarget
      ? parseShielded<{ body: string; senderKind: "user" | "agent"; senderInstanceId?: string; replyToMessageId?: string }>(
          mbt.buildPrepareAppendWorkTargetJson(
            wtBodyS.text, pre.senderKind, pre.senderId, pre.runProof?.instanceId, pre.replyToMessageId,
          ),
          wtBodyS.shielded,
        )
      : undefined;
    phaseStartedAt = performance.now();
    const preparedContext = await messages.prepareAppend({
      requestId: mbt.buildBoundedRequestId("message-prepare", pre.commandId, 200),
      spaceId, channelId: pre.channelId, principal: pre.actor,
      ...(pre.hasPresentedAuthor ? {} : { senderPrincipal: { kind: pre.senderKind as "user" | "agent", id: pre.senderId } }),
      runProof: pre.runProof, ...(workTargetReq ? { workTarget: workTargetReq } : {}),
      ...(dependencies.placement ? { placement: dependencies.placement } : {}),
    });
    const resolvedWorkTarget = preparedContext.workTarget && preparedContext.workTarget.mode !== "bypass"
      ? preparedContext.workTarget : undefined;
    const workTargetMetaVal = resolvedWorkTarget ? workTargetMetadataValue(resolvedWorkTarget) : undefined;
    const effectiveMetaProbe = workTargetMetaVal
      ? { ...sanitizedAppMetadata, xmatrixWorkTargetInstanceId: workTargetMetaVal } : sanitizedAppMetadata;
    const canonicalSenderSnapshot = pre.hasPresentedAuthor
      ? undefined : postgresSenderSnapshot(preparedContext.senderIdentity!, preparedContext.agentRunIdentity);
    const senderSnapshot = pre.appAuthorId
      ? appConnectorMessageSenderSnapshot(pre.appAuthorId)
      : pre.xmatrixAuthor
        ? XMATRIX_MESSAGE_SENDER_SNAPSHOT
        : command.importedAuthor
          ? importedSenderSnapshot(command.importedAuthor, pre.senderId)
          : pre.runProof
            ? { ...agentSenderPresentation(command.senderSnapshot), ...canonicalSenderSnapshot }
            : command.senderSnapshot === undefined
              ? canonicalSenderSnapshot!
              : callMbtDec<Record<string, unknown>>(mbt.stripCallerOriginJson, command.senderSnapshot);
    const commitPlan = callMbtDec<{
      silent: boolean; certifyMessageAsk: boolean; effectiveResidual?: Record<string, unknown>;
      attachmentOwnerUserId?: string; digestCommand: Record<string, unknown>;
    }>(mbt.planAppendCommitJson, {
      sanitizedAppMetadata, hasResolvedWorkTarget: Boolean(resolvedWorkTarget), workTargetMetadataValue: workTargetMetaVal,
      hasVoiceBlock: Boolean(voiceBlockOf(effectiveMetaProbe)), hasVoiceHandoff: Boolean(voiceHandoffOf(effectiveMetaProbe)),
      messageKind: pre.messageKind, hasImportedAuthor: pre.hasImportedAuthor, afterMessageId: command.afterMessageId,
      rawResidual: command.residual, hasSealedAttachments: Boolean(command.sealedAttachments?.length),
      authorityRootUserId: command.authorityRootUserId,
      senderSnapshotUserId: typeof senderSnapshot.userId === "string" ? senderSnapshot.userId : "", command: commandValue,
    });
    durations.prepareMs = performance.now() - phaseStartedAt;
    phaseStartedAt = performance.now();
    const reservation = await messages.reserveAppendSequence({
      requestId: mbt.buildBoundedRequestId("message-reserve", pre.commandId, 200),
      spaceId, channelId: pre.channelId, commandId: pre.commandId, observedPostgresHead: preparedContext.sequence,
      ...(dependencies.placement ? { placement: dependencies.placement } : {}),
    });
    durations.reserveMs = performance.now() - phaseStartedAt;
    phaseStartedAt = performance.now();
    const prepared = await prepareRelayV2MessageRecord({
      messageId: pre.messageId, channelId: pre.channelId, timelineSequence: reservation.sequence,
      senderKind: pre.senderKind, senderId: pre.senderId, messageKind: pre.messageKind,
      payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION, entityVersion: 1, sentAt,
      body: pre.body, senderSnapshot,
      ...(commitPlan.effectiveResidual !== undefined ? { residual: commitPlan.effectiveResidual } : {}),
    });
    const requestDigest = await sha256Hex(canonicalJson(commitPlan.digestCommand));
    durations.encodeMs = performance.now() - phaseStartedAt;
    const appendInput = {
      requestId: mbt.buildBoundedRequestId("message-append", pre.commandId, 200),
      commandId: pre.commandId, spaceId, channelId: pre.channelId, messageId: pre.messageId,
      sequence: reservation.sequence, principal: pre.actor, senderKind: pre.senderKind, senderId: pre.senderId,
      messageKind: pre.messageKind, sentAt, requestDigest, prepared: postgresPreparedMessage(prepared),
      agentSendFingerprint: dependencies.agentSendFingerprint, finalReplyExecutionId: command.finalReplyExecutionId,
      finalReplyVoiceAction: command.finalReplyVoiceAction, senderSnapshot,
      attentionBody: commitPlan.silent ? "" : pre.body, certifyMessageAsk: commitPlan.certifyMessageAsk,
      ...(command.awaitsResponse === true ? { awaitsResponse: true } : {}),
      ...(command.launch === true ? {
        launch: true,
        ...(pre.actor.kind === "user"
          ? { launchActorUserId: pre.actor.id }
          : preparedContext.agentRunIdentity?.registration.ownerUserId
            ? { launchActorUserId: preparedContext.agentRunIdentity.registration.ownerUserId }
            : {}),
      } : {}),
      ...(command.waitsOnUserIds?.length ? { waitsOnUserIds: command.waitsOnUserIds } : {}),
      invocationSelections: command.invocationSelections, runProof: pre.runProof,
      attachments: command.sealedAttachments, attachmentOwnerUserId: commitPlan.attachmentOwnerUserId,
      replyToMessageId: pre.replyToMessageId,
      ...(typeof command.afterMessageId === "string" ? { afterMessageId: command.afterMessageId } : {}),
      ...(typeof command.underMessageId === "string" ? { underMessageId: command.underMessageId } : {}),
      creditsWaived: spaceId === platformAdminSpaceId(env),
      ...(dependencies.placement ? { placement: dependencies.placement } : {}),
    };
    let result: Record<string, unknown>;
    phaseStartedAt = performance.now();
    try {
      result = await messages.append(appendInput, dependencies.dingtalkEffect);
    } catch (error) {
      if (!(error instanceof DatabaseCommitUnknownError)) throw error;
      const recovery = new PostgresMessageRepository(dependencies.recoveryDatabase ?? authorityDatabase);
      result =
        (await recovery.reconcileAppend(
          { requestId: mbt.buildBoundedRequestId("message-reconcile", pre.commandId, 200), commandId: pre.commandId, requestDigest, spaceId },
          dependencies.dingtalkEffect ? { authority: dependencies.dingtalkEffect, bodyHash: appendInput.prepared.bodyHash } : undefined,
        )) ??
        (await recovery.append(
          { ...appendInput, requestId: mbt.buildBoundedRequestId("message-retry", pre.commandId, 200) },
          dependencies.dingtalkEffect,
        ));
    }
    durations.appendMs = performance.now() - phaseStartedAt;
    durations.confirmMs = 0;
    durations.totalMs = performance.now() - startedAt;
    recordMessageCoordination({ env, outcome: "ok", durations });
    logSlowMessageCoordination({ outcome: "ok", commandId: pre.commandId, spaceId, channelId: pre.channelId, durations });
    const sr = shieldJson(result), sb = shieldText(pre.body);
    const swt = resolvedWorkTarget ? shieldJson(resolvedWorkTarget) : { json: "", shielded: false };
    const finalized = parseShielded<{ appendResult: Record<string, unknown>; mediaRecord: Record<string, unknown> }>(
      mbt.finalizeAppendResultJson(
        sr.json, pre.actor.kind, pre.actor.id, preparedContext.agentRunIdentity?.registration.ownerUserId,
        swt.json, pre.messageId, pre.channelId, sb.text,
      ),
      sr.shielded || swt.shielded || sb.shielded,
    );
    await hydrateInlineChannelMediaAttachments(messages, {
      requestId: appendInput.requestId, spaceId, channelId: pre.channelId,
      ...(dependencies.placement ? { placement: dependencies.placement } : {}),
      messages: [finalized.mediaRecord],
    });
    return Array.isArray(finalized.mediaRecord.attachments) && finalized.mediaRecord.attachments.length > 0
      ? { ...finalized.appendResult, attachments: finalized.mediaRecord.attachments }
      : finalized.appendResult;
  } catch (error) {
    durations.totalMs = performance.now() - startedAt;
    const errorCode = mbt.classifyAppendCoordinationErrorCode(
      error instanceof MessageAuthorityError, error instanceof MessageAuthorityError ? error.code : "",
      error instanceof Error, error instanceof Error ? error.name : "",
    );
    recordMessageCoordination({ env, outcome: "error", errorCode, durations });
    logSlowMessageCoordination({ outcome: "error", commandId: pre.commandId, spaceId: observedSpaceId, channelId: pre.channelId, errorCode, durations });
    throw error;
  }
}

const MAX_ISOLATE_CACHE_BUCKETS = 16;
const CHANNEL_SPACE_HINT_TTL_MS = 5 * 60_000;
const CHANNEL_SPACE_HINT_MAX_ENTRIES = 2_048;
const channelRouteHintsByDirectory = new Map<string, SettledCache<string, PostgresMessagePlacement>>();

function directoryChannelRouteHints(env: Env): SettledCache<string, PostgresMessagePlacement> | null {
  const key = stablePostgresCacheKey(env.RELAY_POSTGRES, env.RELAY_POSTGRES_SHARD_ID);
  if (!key) return null;
  let cache = channelRouteHintsByDirectory.get(key);
  if (!cache) {
    if (channelRouteHintsByDirectory.size >= MAX_ISOLATE_CACHE_BUCKETS) channelRouteHintsByDirectory.clear();
    cache = new SettledCache(CHANNEL_SPACE_HINT_MAX_ENTRIES);
    channelRouteHintsByDirectory.set(key, cache);
  }
  return cache;
}

export async function postgresMessageRoute(
  env: Env, channelId: string, requestId: string,
  dependencies: { database?: AuthorityDatabase; fresh?: boolean } = {},
): Promise<PostgresMessagePlacement> {
  const authorityDatabase = dependencies.database ?? database(env);
  const route = await new PostgresSpaceControlRepository(authorityDatabase, configuredShardId(env))
    .resolveChannelSpaceRoute({ requestId, channelId, ...(dependencies.fresh ? { fresh: true } : {}) });
  const placement: PostgresMessagePlacement = { spaceId: route.spaceId, shardId: route.shardId, placementEpoch: route.placementEpoch };
  if (!dependencies.database) directoryChannelRouteHints(env)?.set(channelId, placement, Date.now() + CHANNEL_SPACE_HINT_TTL_MS);
  return placement;
}

export async function postgresCachedMessageRoute(
  env: Env, channelId: string, requestId: string, dependencies: { database?: AuthorityDatabase } = {},
): Promise<{ placement: PostgresMessagePlacement; fromCache: boolean }> {
  const cached = !dependencies.database ? directoryChannelRouteHints(env)?.get(channelId) : undefined;
  return cached ? { placement: cached, fromCache: true }
    : { placement: await postgresMessageRoute(env, channelId, requestId, dependencies), fromCache: false };
}

export function staleChannelRoute(error: unknown): boolean {
  const f = error as { status?: unknown; code?: unknown } | null;
  return mbt.isStaleChannelRoute(
    error instanceof DatabasePlacementStaleError, typeof f?.status === "number",
    typeof f?.status === "number" ? f.status : 0, typeof f?.code === "string" ? f.code : undefined,
  );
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
  const ctx = await postgresMessageQueryContextFromDependencies(env, input, "http-append-receipt", dependencies);
  return ctx.messages.httpAppendReceipt({
    requestId: ctx.requestId, spaceId: ctx.spaceId, channelId: ctx.channelId, principal: ctx.actor,
    messageId: input.messageId, runProof: input.runProof, expectedBodyHash: input.expectedBodyHash,
  });
}

export async function postgresMessageExists(
  env: Env, input: PostgresMessageQueryInput & { messageId: string }, dependencies: PostgresMessageDependencies = {},
): Promise<boolean> {
  const ctx = await postgresMessageQueryContextFromDependencies(env, input, "message-exists", dependencies);
  return ctx.messages.exists({
    requestId: ctx.requestId, spaceId: ctx.spaceId, channelId: ctx.channelId, messageId: input.messageId, principal: ctx.actor,
  });
}

interface PostgresMessageHistoryInput extends PostgresMessageQueryInput {
  documentEndpoints?: readonly [string, string];
  messageId?: string;
  limit?: number;
  expandFoldedTo?: number;
  senderKind?: "user" | "agent" | "app";
  order?: "sequence" | "position";
  before?: string;
  beforeSequence?: number;
  beforePosition?: string;
  beforeMessageId?: string;
  afterSequence?: number;
  afterPosition?: string;
  afterMessageId?: string;
}
type CachedChannelSpacePlacement = { spaceId: string; placement: SpacePlacement };
const channelSpaceHintsByDatabase = new WeakMap<object, SettledCache<string, CachedChannelSpacePlacement>>();
const channelSpaceHintsByDirectory = new Map<string, SettledCache<string, CachedChannelSpacePlacement>>();

function channelSpaceHints(env: Env, dependencies: PostgresMessageDependencies, db: object): SettledCache<string, CachedChannelSpacePlacement> {
  const connectionKey = dependencies.isolateCacheKey ??
    (!dependencies.database ? stablePostgresCacheKey(env.RELAY_POSTGRES, env.RELAY_POSTGRES_SHARD_ID) : undefined);
  if (connectionKey) {
    let cache = channelSpaceHintsByDirectory.get(connectionKey);
    if (!cache) {
      if (channelSpaceHintsByDirectory.size >= MAX_ISOLATE_CACHE_BUCKETS) channelSpaceHintsByDirectory.clear();
      cache = new SettledCache(CHANNEL_SPACE_HINT_MAX_ENTRIES);
      channelSpaceHintsByDirectory.set(connectionKey, cache);
    }
    return cache;
  }
  let cache = channelSpaceHintsByDatabase.get(db);
  if (!cache) { cache = new SettledCache(CHANNEL_SPACE_HINT_MAX_ENTRIES); channelSpaceHintsByDatabase.set(db, cache); }
  return cache;
}

async function runChannelReadWithCachedRoute<T>(
  env: Env, input: { channelId: string; principal: AuthorityPrincipal }, operationPrefix: string,
  dependencies: PostgresMessageDependencies,
  run: (ctx: {
    authorityDatabase: AuthorityDatabase; repository: PostgresMessageRepository; requestId: string;
    channelId: string; actor: MessagePrincipal; route: CachedChannelSpacePlacement;
  }) => Promise<T>,
): Promise<{ channelId: string; value: T }> {
  const actor = principal(input.principal), requestId = `${operationPrefix}:${crypto.randomUUID()}`;
  const channelId = bounded(input.channelId, "channelId");
  const authorityDatabase = dependencies.database ?? database(env);
  const repository = new PostgresMessageRepository(authorityDatabase, dependencies.requestScoped === true);
  const hints = channelSpaceHints(env, dependencies, authorityDatabase);
  const freshHint = hints.get(channelId);
  const resolveRoute = async (fresh = false): Promise<CachedChannelSpacePlacement> => {
    const resolved = await new PostgresSpaceControlRepository(authorityDatabase, configuredShardId(env))
      .resolveChannelSpacePlacement({ requestId, channelId, ...(fresh ? { fresh: true } : {}) });
    hints.set(channelId, { spaceId: resolved.spaceId, placement: resolved.placement }, Date.now() + CHANNEL_SPACE_HINT_TTL_MS);
    return resolved;
  };
  const execute = (route: CachedChannelSpacePlacement) => run({ authorityDatabase, repository, requestId, channelId, actor, route });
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

export async function postgresMessageHistory(
  env: Env, input: PostgresMessageHistoryInput, dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const plan = mbt.planHistoryRequest(
    input.afterSequence !== undefined, input.afterPosition !== undefined, input.order, input.limit !== undefined,
    input.limit ?? 50, input.expandFoldedTo !== undefined, input.expandFoldedTo ?? 0, MAX_FOLD_EXPANDED_HISTORY_LIMIT,
  );
  if (!plan.ok) throw new MessageAuthorityError(plan.errorCode, plan.errorStatus, plan.errorMessage);
  const { channelId, value: loaded } = await runChannelReadWithCachedRoute(
    env, input, "message-history", dependencies,
    async ({ repository, requestId, channelId: scopedChannelId, actor, route }) => {
      const baseQuery = {
        spaceId: route.spaceId, channelId: scopedChannelId, principal: actor, resolvedPlacement: route.placement,
        messageId: input.messageId, before: input.before, documentEndpoints: input.documentEndpoints,
        beforeSequence: input.beforeSequence, beforePosition: input.beforePosition, beforeMessageId: input.beforeMessageId,
        authorKind: input.senderKind,
      };
      const initial = await repository.history({
        ...baseQuery, requestId, afterSequence: input.afterSequence, order: input.order,
        afterPosition: input.afterPosition, afterMessageId: input.afterMessageId, limit: input.limit,
        ...(plan.passExpandFoldedTo ? { expandFoldedTo: plan.expandCap } : {}),
      });
      const finish = async <T extends { hasMore: boolean }>(result: T, candidates: Record<string, unknown>[], hasMore: boolean) => {
        await hydrateInlineChannelMediaAttachments(repository, {
          requestId, spaceId: route.spaceId, channelId: scopedChannelId, placement: route.placement, messages: candidates,
        });
        return { result, candidates, hasMore };
      };
      const initialDecoded = initial.messages.map(postgresProductMessage);
      if (!plan.passExpandFoldedTo || initialDecoded.length === 0) return finish(initial, initialDecoded, initial.hasMore);
      if (initial.foldExpanded) {
        const exp = selectFoldAwareHistoryWindow(initialDecoded as readonly FoldableHistoryMessageLike[], {
          targetVisibleBlocks: plan.requestedLimit, minRawRows: plan.requestedLimit, maxRawRows: plan.expandCap,
          absorbSmallHeadToStart: !initial.hasMore,
        });
        return finish(initial, exp.messages as Record<string, unknown>[], initial.hasMore || exp.hasMoreFromScan);
      }
      if (!initial.hasMore) return finish(initial, initialDecoded, initial.hasMore);
      const fold = selectFoldAwareHistoryWindow(initialDecoded as readonly FoldableHistoryMessageLike[], {
        targetVisibleBlocks: plan.requestedLimit, minRawRows: plan.requestedLimit, maxRawRows: plan.expandCap,
      });
      if (fold.visibleBlocks >= plan.requestedLimit) return finish(initial, initialDecoded, initial.hasMore);
      const expandedPage = await repository.history({ ...baseQuery, requestId: `${requestId}:fold`, order: "position", limit: plan.expandCap });
      const exp = selectFoldAwareHistoryWindow(
        expandedPage.messages.map(postgresProductMessage) as readonly FoldableHistoryMessageLike[],
        {
          targetVisibleBlocks: plan.requestedLimit, minRawRows: plan.requestedLimit, maxRawRows: plan.expandCap,
          absorbSmallHeadToStart: !expandedPage.hasMore,
        },
      );
      return finish(expandedPage, exp.messages as Record<string, unknown>[], expandedPage.hasMore || exp.hasMoreFromScan);
    },
  );
  const { result, candidates, hasMore: baseHasMore } = loaded;
  const budgetRes = mbt.selectHistoryPageByBudget(
    candidates.map((m) => utf8ByteLength(JSON.stringify(m))), plan.forward, 4 * 1024 * 1024,
  );
  if (!budgetRes.ok) throw new MessageAuthorityError(budgetRes.errorCode, budgetRes.errorStatus, budgetRes.errorMessage);
  const messages = candidates.slice(budgetRes.startIndex, budgetRes.endIndex);
  const meta = JSON.parse(mbt.buildHistoryResponseMetaJson(
    channelId, baseHasMore, messages.length, candidates.length, result.historyHeadSequence, result.contentRevision,
    result.principalAckedSequence !== undefined ? JSON.stringify(result.principalAckedSequence) : "",
    result.principalFreshInkReadState ? shieldJson(result.principalFreshInkReadState).json : "",
  )) as Record<string, unknown>;
  return { ...meta, messages };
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
  hasMore: boolean; nextCursor?: { editedAt: string; sequence: number };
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
        message: postgresProductMessage(entry.message), notifyAgentsMaxVersion: entry.notifyAgentsMaxVersion,
        notifyMentionScope: entry.notifyMentionScope, notifyingEdits: entry.notifyingEdits,
      }));
      await hydrateInlineChannelMediaAttachments(repository, {
        requestId, spaceId: route.spaceId, channelId: scopedChannelId, placement: route.placement,
        messages: entries.map((e) => e.message),
      });
      return { entries, hasMore: page.hasMore, ...(page.nextCursor ? { nextCursor: page.nextCursor } : {}) };
    },
  );
  return value;
}

const BATCH_TAILS_PER_CHANNEL_BYTE_BUDGET = DEFAULT_BATCH_TAIL_PER_CHANNEL_MAX_BYTES;
const BATCH_TAILS_TOTAL_BYTE_BUDGET = DEFAULT_BATCH_TAIL_TOTAL_MAX_BYTES;

export interface PostgresBatchChannelHistoryTail {
  channelId: string; messages: Record<string, unknown>[]; hasMore: boolean; historyHeadSequence: number;
  contentAuthority: { protocolVersion: 1; contentRevision: number }; emptyMemoryContext?: true;
  pageEdits?: { spaceId: string; messageIds: string[]; edits: unknown[] };
}

export async function postgresBatchChannelHistoryTails(
  env: Env,
  input: { readonly spaceId: string; readonly channelIds: readonly string[]; readonly limit?: number; readonly principal: AuthorityPrincipal },
  dependencies: { database?: AuthorityDatabase } = {},
): Promise<{ tails: PostgresBatchChannelHistoryTail[] }> {
  const actor = principal(input.principal), authorityDatabase = dependencies.database ?? database(env);
  const requestedLimit = input.limit ?? 25, expandCap = MAX_BATCH_FOLD_EXPANDED_HISTORY_LIMIT;
  const requestId = `message-batch-tails:${crypto.randomUUID()}`;
  const result = await readBatchChannelHistoryTails(authorityDatabase, {
    requestId, spaceId: input.spaceId, channelIds: input.channelIds, limit: input.limit,
    ...(expandCap > requestedLimit ? { expandFoldedTo: expandCap } : {}),
    perChannelMaxBytes: BATCH_TAILS_PER_CHANNEL_BYTE_BUDGET, totalMaxBytes: BATCH_TAILS_TOTAL_BYTE_BUDGET, principal: actor,
  });
  const decodedByChannel = new Map<string, {
    messages: Record<string, unknown>[]; hasMore: boolean; historyHeadSequence: number;
    contentRevision: number; hasPageEdits?: boolean; emptyMemoryContext?: true;
  }>();
  const storeTail = (tail: (typeof result.tails)[number], messages: Record<string, unknown>[], hasMore: boolean) => {
    decodedByChannel.set(tail.channelId, {
      messages, hasMore, historyHeadSequence: tail.historyHeadSequence, contentRevision: tail.contentRevision,
      ...(tail.hasPageEdits !== undefined ? { hasPageEdits: tail.hasPageEdits } : {}),
      ...(tail.emptyMemoryContext ? { emptyMemoryContext: true } : {}),
    });
  };
  const storeFolded = (tail: (typeof result.tails)[number], decoded: Record<string, unknown>[]) => {
    const sel = selectFoldAwareHistoryWindow(decoded as readonly FoldableHistoryMessageLike[], {
      targetVisibleBlocks: requestedLimit, minRawRows: requestedLimit, maxRawRows: expandCap,
      absorbSmallHeadToStart: !tail.hasMore && !tail.byteTrimmed,
    });
    storeTail(tail, sel.messages as Record<string, unknown>[], tail.hasMore || sel.hasMoreFromScan);
  };
  const underfilledChannelIds: string[] = [];
  const messageByteLengths = new Map<Record<string, unknown>, number>();
  const messageByteLength = (entry: Record<string, unknown>): number => {
    const cached = messageByteLengths.get(entry);
    if (cached !== undefined) return cached;
    const size = utf8ByteLength(JSON.stringify(entry));
    messageByteLengths.set(entry, size);
    return size;
  };
  let phase1EstimatedBytes = 0;
  for (const tail of result.tails) {
    const decoded = tail.messages.map(postgresProductMessage);
    for (const entry of decoded) phase1EstimatedBytes += messageByteLength(entry) + 256;
    if (tail.foldExpanded && expandCap > requestedLimit && decoded.length > 0) { storeFolded(tail, decoded); continue; }
    storeTail(tail, decoded, tail.hasMore);
    if (!tail.foldExpanded && !tail.byteTrimmed && expandCap > requestedLimit && tail.hasMore && decoded.length > 0) {
      const fold = selectFoldAwareHistoryWindow(decoded as readonly FoldableHistoryMessageLike[], {
        targetVisibleBlocks: requestedLimit, minRawRows: requestedLimit, maxRawRows: expandCap,
      });
      if (fold.visibleBlocks < requestedLimit) underfilledChannelIds.push(tail.channelId);
    }
  }
  const phase2 = mbt.planBatchTailsFoldPhase2(underfilledChannelIds.length, phase1EstimatedBytes, BATCH_TAILS_TOTAL_BYTE_BUDGET);
  if (phase2.shouldRunPhase2) {
    const expanded = await readBatchChannelHistoryTails(authorityDatabase, {
      requestId: `${requestId}:fold`, spaceId: input.spaceId, channelIds: underfilledChannelIds, limit: expandCap,
      perChannelMaxBytes: BATCH_TAILS_PER_CHANNEL_BYTE_BUDGET, totalMaxBytes: phase2.phase2TotalMaxBytes, principal: actor,
    });
    for (const tail of expanded.tails) storeFolded(tail, tail.messages.map(postgresProductMessage));
  }
  const channelSpecs = result.tails.flatMap((tail) => {
    const r = decodedByChannel.get(tail.channelId);
    return r ? [{ channelId: tail.channelId, hasMore: r.hasMore, messageBytes: r.messages.map(messageByteLength) }] : [];
  });
  const trims = JSON.parse(mbt.planBatchTailByteTrimsJson(
    JSON.stringify(channelSpecs), BATCH_TAILS_PER_CHANNEL_BYTE_BUDGET, BATCH_TAILS_TOTAL_BYTE_BUDGET,
  )) as Array<{ channelId: string; keepStartIndex: number; keepCount: number; hasMore: boolean; omitChannel: boolean }>;
  const tails: PostgresBatchChannelHistoryTail[] = [];
  for (const trim of trims) {
    if (trim.omitChannel) continue;
    const resolved = decodedByChannel.get(trim.channelId);
    if (!resolved) continue;
    const kept = resolved.messages.slice(trim.keepStartIndex, trim.keepStartIndex + trim.keepCount);
    const agentMessageIds = resolved.hasPageEdits === false
      ? mbt.extractBatchTailAgentMessageIds(
          shieldJson(kept.map((entry) => {
            const sender = plainRecord(entry.from);
            return {
              messageId: entry.messageId,
              ...(sender ? { from: { kind: sender.kind } } : {}),
            };
          })).json,
        )
      : undefined;
    tails.push({
      channelId: trim.channelId, messages: kept, hasMore: trim.hasMore,
      historyHeadSequence: resolved.historyHeadSequence,
      contentAuthority: { protocolVersion: 1, contentRevision: resolved.contentRevision },
      ...(resolved.emptyMemoryContext ? { emptyMemoryContext: true } : {}),
      ...(agentMessageIds !== undefined ? { pageEdits: { spaceId: input.spaceId, messageIds: agentMessageIds, edits: [] } } : {}),
    });
  }
  return { tails };
}

export function projectMessageOutlineCandidates(candidates: readonly MessageOutlineCandidate[]): ChannelOutlineEntry[] {
  return callMbtJson<ChannelOutlineEntry[]>(
    mbt.projectMessageOutlineEntriesJson,
    candidates.map((candidate) => {
      const bundle = candidate.payloadBundleBase64
        ? decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(candidate.payloadBundleBase64)) : undefined;
      const body = bundle?.body ?? candidate.legacyBody ?? "";
      const metadata = relayV2MessageRichFieldsFromBundle(bundle ?? null).appMetadata;
      return {
        messageId: candidate.messageId, timelineSequence: candidate.timelineSequence,
        ...(candidate.position ? { position: candidate.position } : {}),
        authorKind: candidate.authorKind, messageKind: candidate.messageKind, body,
        isRetiredPlan: Boolean(metadata && isRetiredPlanActivity(metadata)),
        isOutlineEligible: body ? isOutlineEligibleChannelBody(body, metadata) : false,
      };
    }),
  );
}

export async function postgresDocumentWindows(
  env: Env, input: { channelId: string; principal: AuthorityPrincipal; messageIds: readonly string[] },
  dependencies: PostgresMessageDependencies = {},
) {
  const { value } = await runChannelReadWithCachedRoute(
    env, input, "document-window", dependencies,
    ({ authorityDatabase, requestId, channelId, actor, route }) => readChannelDocumentWindows(authorityDatabase, {
      requestId, spaceId: route.spaceId, channelId, principal: actor, resolvedPlacement: route.placement, messageIds: input.messageIds,
    }),
  );
  return new Map([...value].map(([id, rows]) => [id, rows.map((row) => postgresProductMessage(row) as unknown as ChannelMessage)]));
}

export async function postgresMessageOutline(
  env: Env, input: { channelId: string; principal: AuthorityPrincipal; limit?: number },
  dependencies: PostgresMessageDependencies = {},
): Promise<ChannelOutlineResponse> {
  const { channelId, value: candidates } = await runChannelReadWithCachedRoute(
    env, input, "message-outline", dependencies,
    ({ repository, requestId, channelId: scopedChannelId, actor, route }) => repository.outlineCandidates({
      requestId, spaceId: route.spaceId, channelId: scopedChannelId, principal: actor, resolvedPlacement: route.placement, limit: input.limit,
    }),
  );
  return { channelId, entries: projectMessageOutlineCandidates(candidates) };
}

function postgresProductThreadSummary(value: unknown): Record<string, unknown> | undefined {
  if (!plainRecord(value)) return undefined;
  const validated = callMbtJson<{ channelId: string; updatedAt: string; replyCount: number; replies: Record<string, unknown>[] } | null>(
    mbt.validateProductThreadSummaryJson, value,
  );
  return validated ? { ...validated, replies: validated.replies.map(postgresProductMessage) } : undefined;
}

export function postgresProductMessage(message: Record<string, unknown>): Record<string, unknown> {
  const payload = typeof message.payloadBundleBase64 === "string"
    ? decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(message.payloadBundleBase64)) : null;
  const senderKind = String(message.senderKind || "user"), senderId = String(message.senderId || "");
  const rich = relayV2MessageRichFieldsFromBundle(payload), tombstoneSender = plainRecord(message.tombstoneSender);
  const from = payload
    ? productMessageSenderPresentation(payload.senderSnapshot, senderKind, senderId)
    : tombstoneSender && (senderKind === "user" || senderKind === "agent")
      ? productMessageSenderPresentation(tombstoneSender, senderKind, senderId) : undefined;
  const publicationEvidence = payload ? messagePublicationEvidence(message) : undefined;
  const thread = postgresProductThreadSummary(message.threadSummary);
  const { payloadBundleBase64: _pb, fieldPresenceBase64: _fp, threadSummary: _ts, ...wireMessage } = message;
  const projected = callMbtJson<Record<string, unknown>>(mbt.projectProductMessageJson, {
    message: wireMessage, payload, rich, publicationEvidence, from,
    questionnaireState: questionnaireStateOf(message.annotations), commandResult: commandResultOf(message.annotations),
    attachmentKinds: Array.isArray(message.attachments)
      ? message.attachments.map((att: Record<string, unknown>) => attachmentKind(String(att?.mimeType ?? ""), String(att?.name ?? "")))
      : undefined,
  });
  if (thread !== undefined) projected.thread = thread;
  return projected;
}

export async function postgresMessageAcknowledge(
  env: Env, channelIdValue: string, input: Record<string, unknown>,
  dependencies: PostgresMessageDependencies & { spaceId?: string } = {},
) {
  const { commandId, actor, requestId, channelId, spaceId, messages } =
    await postgresMessageCommandContextFromDependencies(env, channelIdValue, input, "message-ack", dependencies, dependencies.spaceId);
  const sa = shieldJson(actor), si = shieldJson(input);
  const plan = unwrapDecision<{
    hasSequence: boolean; sequence?: number; messageId?: string;
    optionalFields: Record<string, unknown>; digestPayload: Record<string, unknown>;
  }>(mbt.planAcknowledgeJson(channelId, sa.json, si.json), sa.shielded || si.shielded);
  const sequence = input.sequence === undefined ? undefined : Number(input.sequence);
  const requestDigest = await sha256Hex(
    canonicalJson(plan.hasSequence && plan.sequence === undefined ? { ...plan.digestPayload, sequence } : plan.digestPayload),
  );
  return messages.acknowledge({
    requestId, commandId, requestDigest, spaceId, channelId, principal: actor, sequence, messageId: plan.messageId,
    ...plan.optionalFields,
  });
}

export interface CollaborativeChannelBlockSnapshot {
  crdtState?: Uint8Array; spaceId: string; channelId: string; blockId: string;
  body: string; entityVersion: number; canEdit: boolean; hasAttachments?: boolean;
}

export async function channelDocumentSessionAccess(env: Env, channelId: string, id: string) {
  const { actor, requestId, authorityDatabase, spaceId } = await postgresMessageQueryContextFromDependencies(
    env, { channelId, principal: { kind: "user", id } }, "document.session.access", {},
  );
  return new PostgresSpaceControlRepository(authorityDatabase, configuredShardId(env))
    .getChannel({ requestId, spaceId, channelId, principal: actor });
}

async function loadAuthorizedChannelBlockBundle(
  env: Env,
  input: { channelId: string; blockId: string; principal: AuthorityPrincipal; operation: string; requireWrite: boolean; allowAgent?: boolean },
  dependencies: PostgresMessageDependencies = {},
) {
  const { actor, requestId, authorityDatabase, channelId, spaceId, messages } =
    await postgresMessageQueryContextFromDependencies(env, { channelId: input.channelId, principal: input.principal }, input.operation, dependencies);
  const blockId = bounded(input.blockId, "blockId");
  const channelAccess = await new PostgresSpaceControlRepository(authorityDatabase, configuredShardId(env))
    .getChannel({ requestId, spaceId, channelId, principal: actor });
  const baseAccess = {
    requireWrite: input.requireWrite, actorKind: actor.kind, allowAgent: input.allowAgent === true,
    canWrite: channelAccess.canWrite, canRead: channelAccess.canRead, checkCoedit: false,
  };
  callMbtDec(mbt.evaluateBlockAccessJson, { ...baseAccess, checkCandidate: false });
  const candidate = await messages.mutationCandidate({
    requestId, spaceId, channelId, messageId: blockId, principal: actor,
    loadDocument: input.operation === "channel-block-yjs-read",
    ...(input.requireWrite ? { family: "edit-message" as const } : { access: "participant" as const }),
  });
  callMbtDec(mbt.evaluateBlockAccessJson, {
    ...baseAccess, checkCandidate: true, recalled: Boolean(candidate.recalledAt),
    deleted: Boolean(candidate.deletedAt), hasPayloadBundle: typeof candidate.payloadBundleBase64 === "string",
  });
  const bundle = decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(candidate.payloadBundleBase64 as string));
  return { spaceId, channelId, blockId, candidate, bundle, channel: channelAccess.channel };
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
): Promise<{ spaceId: string; channelId: string; blockId: string; body: string; entityVersion: number }> {
  const { spaceId, channelId, blockId, candidate, bundle } = await loadAuthorizedChannelBlockBundle(
    env, { ...input, operation: "channel-block-text-read", requireWrite: false }, dependencies,
  );
  return { spaceId, channelId, blockId, body: bundle.body, entityVersion: Number(candidate.entityVersion) };
}

export async function postgresReadCollaborativeChannelBlock(
  env: Env, input: { channelId: string; blockId: string; principal: AuthorityPrincipal; allowAgent?: boolean },
  dependencies: PostgresMessageDependencies = {},
): Promise<CollaborativeChannelBlockSnapshot> {
  const { spaceId, channelId, blockId, candidate, bundle } = await loadAuthorizedChannelBlockBundle(
    env, { ...input, operation: "channel-block-yjs-read", requireWrite: true }, dependencies,
  );
  callMbtDec(mbt.evaluateBlockAccessJson, {
    requireWrite: true, actorKind: input.principal.kind, allowAgent: input.allowAgent === true,
    canWrite: true, canRead: true, checkCandidate: false, checkCoedit: true, blockId,
    senderKind: String(candidate.senderKind), messageKind: String(candidate.messageKind), appMetadata: bundle.residual?.appMetadata,
  });
  return {
    spaceId, channelId, blockId, body: bundle.body,
    ...(candidate.crdtState instanceof Uint8Array ? { crdtState: candidate.crdtState } : {}),
    entityVersion: Number(candidate.entityVersion), canEdit: true,
    hasAttachments: Array.isArray(candidate.attachments) && candidate.attachments.length > 0,
  };
}

const MAX_MESSAGE_MUTATION_CONFLICT_ATTEMPTS = 5;
const normalizeMessageBodyForMerge = (body: string): string => trimOuterChar(body.replace(/\r\n?/gu, "\n"), "\n");

function prepareTombstoneCandidate(
  env: Env, spaceId: string, actor: MessagePrincipal, candidate: Record<string, unknown>, messageId: string,
): { previousBody: string | null; escalatedAuthorOnly: boolean; recordBlockRevision: boolean } {
  const isOriginalAuthor = candidate.senderKind === actor.kind && candidate.senderId === actor.id;
  let decodedBundle: ReturnType<typeof decodeRelayV2MessagePayloadBundle> | undefined;
  let previousBody: string | null = null;
  if (typeof candidate.payloadBundleBase64 === "string") {
    try { decodedBundle = decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(candidate.payloadBundleBase64)); previousBody = decodedBundle.body; }
    catch { previousBody = null; }
  }
  const appMeta = decodedBundle?.residual?.appMetadata;
  const isDismissibleProblem = actor.kind === "user" &&
    (isDismissibleProblemMessageKind(candidate.messageKind) || isDismissibleProblemNoticeMetadata(plainRecord(appMeta)));
  const gate = tombstoneMutationGate({
    isOriginalAuthor, isStreaming: Boolean(decodedBundle && isStreamingBlockMetadata(appMeta)),
    isCollaborativelyEditable: mbt.isCollaborativelyEditableBlock(
      messageId, String(candidate.senderKind), String(candidate.messageKind), appMeta ? shieldJson(appMeta).json : "",
    ) || isDismissibleProblem,
    actorIsUser: actor.kind === "user", revisionsFlagEnabled: isBlockRevisionsEnabled(env, spaceId),
  });
  if (gate.verdict === "reject_streaming") {
    throw new MessageAuthorityError("block_streaming", 409, "Cannot remove a block while it is streaming");
  }
  if (gate.verdict === "reject_not_editable") {
    throw new MessageAuthorityError("message_not_editable", 409, "System, app, and card blocks cannot be removed collaboratively");
  }
  return { previousBody, escalatedAuthorOnly: gate.verdict === "allow_author_escalated", recordBlockRevision: gate.recordBlockRevision };
}

function buildTombstoneProductMessage(
  candidate: Record<string, unknown>,
  input: { messageId: string; channelId: string; sequence: unknown; entityVersion: unknown; kind: "recall" | "delete"; recalledAt?: unknown; deletedAt?: unknown },
): Record<string, unknown> {
  const sc = shieldJson(candidate), sf = shieldJson(postgresProductMessage(candidate).from), si = shieldJson(input);
  return parseShielded(mbt.buildTombstoneProductMessageJson(sc.json, sf.json, si.json), sc.shielded || sf.shielded || si.shielded);
}

function decodeLocalPayloadBundle(candidate: Record<string, unknown>) {
  if (typeof candidate.payloadBundleBase64 !== "string") {
    throw new MessageAuthorityError("message_payload_not_local", 409, "Archived block content must be restored before mutation");
  }
  return decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(candidate.payloadBundleBase64));
}

function prepareUpdatedRelayRecord(
  candidate: Record<string, unknown>,
  input: {
    messageId: string; channelId: string; expectedEntityVersion: number; editedAt: string; body: string;
    senderSnapshot: ReturnType<typeof decodeRelayV2MessagePayloadBundle>["senderSnapshot"]; residual?: Record<string, unknown>;
  },
) {
  return prepareRelayV2MessageRecord({
    messageId: input.messageId, channelId: input.channelId, timelineSequence: Number(candidate.sequence),
    senderKind: String(candidate.senderKind), senderId: String(candidate.senderId), messageKind: String(candidate.messageKind),
    payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION, entityVersion: input.expectedEntityVersion + 1,
    sentAt: String(candidate.sentAt), editedAt: input.editedAt, body: input.body, senderSnapshot: input.senderSnapshot,
    ...(input.residual === undefined ? {} : { residual: input.residual }),
  });
}

export async function reanchorTargetInlineComments(
  authorityDatabase: AuthorityDatabase,
  input: {
    readonly requestId: string; readonly spaceId: string; readonly channelId: string;
    readonly targetMessageId: string; readonly targetParentMessageId?: string | null;
    readonly previousBody: string; readonly nextBody: string; readonly editedAt: string;
  },
): Promise<Record<string, unknown>[]> {
  if (!mbt.shouldScanInlineComments(
    input.previousBody, input.nextBody, Boolean(parseInlineCommentBlock(input.previousBody)), Boolean(parseInlineCommentBlock(input.nextBody)),
  )) return [];
  const candidates = await listTargetInlineCommentCandidates(authorityDatabase, {
    requestId: mbt.buildBoundedRequestId(input.requestId, "comment-scan", 200),
    spaceId: input.spaceId, channelId: input.channelId, targetMessageId: input.targetMessageId, targetParentMessageId: input.targetParentMessageId,
  }).catch((error: unknown) => {
    captureServerErrorDiagnostic("message_edit.inline_comment_scan", error, { channelId: input.channelId, targetMessageId: input.targetMessageId });
    return [];
  });
  const updatedFrames: Record<string, unknown>[] = [];
  let project: ReturnType<typeof documentPassageTransform> | undefined;
  for (const commentRow of candidates) {
    let commentBundle: ReturnType<typeof decodeRelayV2MessagePayloadBundle>;
    try { commentBundle = decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(commentRow.payloadBundleBase64)); } catch { continue; }
    const parsed = parseInlineCommentBlock(commentBundle.body);
    if (!mbt.shouldReanchorInlineComment(Boolean(parsed), parsed?.targetMessageId ?? "", input.targetMessageId, parsed?.status ?? "", Boolean(parsed?.range))) continue;
    project ??= documentPassageTransform(input.previousBody, input.nextBody);
    const moved = project(parsed!.range!);
    const nextCommentBody = withInlineCommentAnchor(
      commentBundle.body, moved ? { range: moved.range, quote: moved.text || parsed!.quote } : { clearRange: true },
    );
    if (nextCommentBody === commentBundle.body) continue;
    try {
      const stored = postgresPreparedMessage(await prepareUpdatedRelayRecord(commentRow, {
        messageId: commentRow.messageId, channelId: input.channelId, expectedEntityVersion: commentRow.entityVersion,
        editedAt: input.editedAt, body: nextCommentBody, senderSnapshot: commentBundle.senderSnapshot,
        ...(commentBundle.residual === undefined ? {} : { residual: commentBundle.residual }),
      }));
      const persisted = await updateInlineCommentAnchorMessage(authorityDatabase, {
        requestId: mbt.buildBoundedRequestId(`${input.requestId}:comment`, commentRow.messageId, 200),
        spaceId: input.spaceId, channelId: input.channelId, messageId: commentRow.messageId,
        expectedVersion: commentRow.entityVersion, prepared: stored, editedAt: input.editedAt,
      });
      if (!persisted.updated) continue;
      updatedFrames.push({
        ...postgresProductMessage({
          ...commentRow, payloadBundleBase64: stored.payloadBundleBase64, bodyHash: stored.bodyHash,
          senderSnapshotDigest: stored.senderSnapshotDigest, recordDigest: stored.recordDigest,
          editedAt: persisted.editedAt ?? input.editedAt,
        }),
        entityVersion: persisted.entityVersion ?? commentRow.entityVersion + 1,
      });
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
    expectedEntityVersion: number; family: "edit-message" | "message-rich-reply-app-metadata"; incomingBody: unknown;
    liveAuthors?: readonly unknown[]; baseBody?: string; fold?: unknown; actorSnapshot?: Record<string, unknown>; appMetadata?: unknown; replyToMessageId?: unknown;
  },
) {
  const { spaceId, channelId, messageId, actor, candidate, expectedEntityVersion, family, actorSnapshot } = input;
  const bundle = decodeLocalPayloadBundle(candidate), existingAppMetadata = plainRecord(bundle.residual?.appMetadata);
  const pre = callMbtDec<{ incomingBody: string; isOriginalAuthor: boolean; sameLastWriter: boolean }>(
    mbt.planEditCandidatePreflightJson,
    {
      family, bundleBody: bundle.body, hasIncomingBody: input.incomingBody !== undefined,
      incomingBodyIsString: typeof input.incomingBody === "string",
      incomingBody: typeof input.incomingBody === "string" ? input.incomingBody : "",
      hasFold: input.fold !== undefined, actorKind: actor.kind, actorId: actor.id,
      senderKind: String(candidate.senderKind), senderId: String(candidate.senderId),
      messageId, messageKind: String(candidate.messageKind), existingAppMetadata,
    },
  );
  const candidateAttachments = Array.isArray(candidate.attachments) ? candidate.attachments : [];
  let body = family === "edit-message" ? canonicalizeAttachmentRefsByList(pre.incomingBody, candidateAttachments) : pre.incomingBody;
  if (family === "edit-message") {
    if (input.baseBody !== undefined) {
      const normalizedBase = canonicalizeAttachmentRefsByList(normalizeMessageBodyForMerge(input.baseBody), candidateAttachments);
      const normalizedCurrent = canonicalizeAttachmentRefsByList(normalizeMessageBodyForMerge(bundle.body), candidateAttachments);
      const normalizedIncoming = canonicalizeAttachmentRefsByList(normalizeMessageBodyForMerge(body), candidateAttachments);
      const mergeMode = blockSessionPgMergeMode(normalizedBase === normalizedCurrent, normalizedIncoming === normalizedCurrent, pre.sameLastWriter);
      if (mergeMode === "same_actor_word_merge_or_incoming") {
        if (normalizedIncoming.startsWith(normalizedCurrent)) body = normalizedIncoming;
        else {
          const wordMerge = mergePageWords(`${normalizedBase}\n`, `${normalizedCurrent}\n`, `${normalizedIncoming}\n`);
          body = wordMerge.ok ? normalizeMessageBodyForMerge(wordMerge.text) : body;
        }
      } else if (mergeMode === "cross_actor_converge_prefer_incoming") {
        body = normalizeMessageBodyForMerge(mergePageConverging(`${normalizedBase}\n`, `${normalizedCurrent}\n`, `${normalizedIncoming}\n`, "theirs").text);
      }
      if (utf8ByteLength(body) > 64 * 1024) throw new MessageAuthorityError("invalid_command", 400, "body is invalid");
    }
    const editAdmission = evaluateMessageAdmission(body, { isSystemFactNotice: false });
    if (editAdmission.rejectRetiredControl) {
      throw new MessageAuthorityError(
        CHANNEL_CONTROL_CONTRACT.singleMessageWriteBoundary.rejectionCode, 400,
        editAdmission.notice ?? "Imperative agent control commands are retired", false, editAdmission.retiredControl,
      );
    }
  }
  let foldAction: "keep" | "clear" | "set" | "invalid" = "keep", normalizedFold: unknown;
  if (family === "edit-message") {
    if (input.fold === null) foldAction = "clear";
    else if (input.fold !== undefined) { normalizedFold = normalizeBlockFold(input.fold, body); foldAction = normalizedFold ? "set" : "invalid"; }
  }
  const incomingAppMetaRec = plainRecord(input.appMetadata);
  const metaPlan = callMbtDec<{ hasResidual: boolean; residual?: Record<string, unknown>; recordBlockRevision: boolean; editedBy?: Record<string, unknown> }>(
    mbt.planEditMetadataAndResidualJson,
    {
      family, body, isOriginalAuthor: pre.isOriginalAuthor, existingAppMetadata, bundleResidual: bundle.residual,
      hasBundleResidual: Object.prototype.hasOwnProperty.call(bundle, "residual"), actorSnapshot, candidateFrom: plainRecord(candidate.from),
      hasReplyToMessageId: input.replyToMessageId !== undefined, replyToMessageId: input.replyToMessageId,
      hasAppMetadata: input.appMetadata !== undefined,
      sanitizedIncomingAppMetadata: incomingAppMetaRec ? stripCallerWorkTargetMetadata(incomingAppMetaRec) : input.appMetadata,
      liveAuthors: input.liveAuthors, senderKind: candidate.senderKind, senderId: candidate.senderId,
      foldAction, normalizedFold, bodyChanged: bundle.body !== body,
      editStart: bundle.body !== body ? commonAffixLengths(bundle.body, body).prefix : 0,
      revisionsFlagEnabled: isBlockRevisionsEnabled(env, spaceId),
    },
  );
  const editedAt = new Date().toISOString();
  const stored = postgresPreparedMessage(await prepareUpdatedRelayRecord(candidate, {
    messageId, channelId, expectedEntityVersion, editedAt, body, senderSnapshot: bundle.senderSnapshot,
    ...(metaPlan.hasResidual ? { residual: metaPlan.residual } : {}),
  }));
  return {
    bundle, body, incomingBody: pre.incomingBody, editedAt, stored,
    recordBlockRevision: metaPlan.recordBlockRevision, mergeDroppedIncoming: false,
    ...(metaPlan.editedBy ? { editedBy: metaPlan.editedBy } : {}),
  };
}

export async function postgresMessageMutation(
  env: Env,
  family:
    | "edit-message" | "recall-message" | "delete-message" | "message-reaction"
    | "message-annotation" | "document-comment-annotation" | "message-attachment" | "message-rich-reply-app-metadata",
  input: Record<string, unknown>, dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const { commandId, actor, requestId, channelId, spaceId, messages, authorityDatabase } =
    await postgresMessageCommandContextFromInput(env, input, "message-mutation", dependencies);
  let messageId = typeof input.messageId === "string" ? input.messageId.trim() : "";
  if (!messageId && family === "message-annotation" && input.action === "remove") {
    messageId = await messages.annotationMessageId({
      requestId, spaceId, channelId, annotationId: bounded(input.annotationId, "annotationId"), principal: actor,
    });
  }
  messageId = bounded(messageId, "messageId");
  const { sealedAttachments: _sealedAttachments, skipYjsSync: _skipYjsSync, ...digestInput } = input;
  const requestDigest = await sha256Hex(canonicalJson(JSON.parse(JSON.stringify({ family, input: digestInput }))));
  const explicitExpectedVersion = input.expectedEntityVersion !== undefined;
  const maxAttempts = explicitExpectedVersion ? 1 : MAX_MESSAGE_MUTATION_CONFLICT_ATTEMPTS;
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
          ...(input.skipYjsSync === true && Array.isArray(input.liveAuthors) ? { liveAuthors: input.liveAuthors } : {}),
          ...(effectiveBaseBody !== undefined ? { baseBody: effectiveBaseBody } : {}),
          ...(input.fold !== undefined ? { fold: input.fold } : {}),
          ...(actorSnapshot ? { actorSnapshot } : {}),
          ...(input.appMetadata !== undefined ? { appMetadata: input.appMetadata } : {}),
          ...(input.replyToMessageId !== undefined ? { replyToMessageId: input.replyToMessageId } : {}),
        });
        if (attempt === 0) initialCandidateBody = preparedEdit.bundle.body;
        const { bundle, body, incomingBody, editedAt, stored, recordBlockRevision, mergeDroppedIncoming } = preparedEdit;
        const disp = callMbtDec<{
          diffBase: string; shouldComputeEditScope: boolean; launchOnEdit: boolean; selectionMatchesBody: boolean;
          settleRecoveryOpIds: boolean; passTreeEdits: boolean; bodyChanged: boolean; diffBaseChanged: boolean; sourceExecutionId?: string;
        }>(mbt.planEditUpdateDispatchJson, {
          family, actorKind: actor.kind, actorId: actor.id, senderKind: String(candidate.senderKind), senderId: String(candidate.senderId),
          bundleBody: bundle.body, body, incomingBody, explicitExpectedVersion, baseBodyMatchesBundle: input.baseBody === bundle.body,
          hasInputBody: input.body !== undefined, inputBodyIsString: typeof input.body === "string",
          hasVoiceTranscript: input.voiceTranscript !== undefined,
          diffPreviousBody: typeof input.diffPreviousBody === "string" ? input.diffPreviousBody : undefined,
          hasInvocationSelections: input.invocationSelections !== undefined, mergeDroppedIncoming,
          hasLiveEdits: input.liveEdits instanceof LiveDocumentEdits,
          sourceExecutionId: typeof input.sourceExecutionId === "string" ? input.sourceExecutionId : undefined,
        });
        const editScope = disp.shouldComputeEditScope
          ? effectiveEditMentionScope({ body, from: { kind: candidate.senderKind } }, disp.diffBase) : undefined;
        const wakeMentionScope = editScope ? canonicalEditWakeMentionScope(editScope) : null;
        const recoveryOpIds = family === "edit-message" && input.recoveryOpIds !== undefined
          ? normalizeDocumentRecoveryOpIds(input.recoveryOpIds) : [];
        let result: Record<string, unknown>;
        try {
          result = await messages.updatePrepared({
            ...base, family, editedAt, prepared: stored, recordBlockRevision, previousBody: bundle.body, nextBody: body,
            ...(disp.passTreeEdits ? { treeEdits: (input.liveEdits as LiveDocumentEdits).edits } : {}),
            includeLiveRouting: family === "edit-message", wakeMentionScope,
            ...(preparedEdit.editedBy ? { editedBy: preparedEdit.editedBy } : {}),
            ...(recordBlockRevision && disp.sourceExecutionId ? { sourceExecutionId: disp.sourceExecutionId } : {}),
            ...(disp.launchOnEdit ? { launch: true } : {}),
            ...(disp.launchOnEdit && disp.selectionMatchesBody && input.invocationSelections !== undefined
              ? { invocationSelections: input.invocationSelections } : {}),
            ...(recoveryOpIds.length > 0 ? { recoveryOpIds, settleRecoveryOpIds: disp.settleRecoveryOpIds } : {}),
          });
        } catch (updateError: unknown) {
          if (updateError instanceof MessageAuthorityError && updateError.code === "recovery_op_already_settled") {
            const sd = updateError.details ? shieldJson(updateError.details) : { json: "", shielded: false };
            const scb = shieldText(bundle.body), srb = shieldText(incomingBody);
            throw new MessageAuthorityError(
              updateError.code, updateError.status, updateError.message, updateError.retryable, updateError.reason,
              parseShielded(
                mbt.buildRecoveryOpConflictDetailsJson(sd.json, Number(candidate.entityVersion), scb.text, srb.text),
                sd.shielded || scb.shielded || srb.shielded,
              ),
            );
          }
          throw updateError;
        }
        if (family !== "edit-message") return result;
        const { liveRouting, ...editResult } = result;
        const editedMessage: Record<string, unknown> = {
          ...postgresProductMessage({
            ...candidate, payloadBundleBase64: stored.payloadBundleBase64, bodyHash: stored.bodyHash,
            senderSnapshotDigest: stored.senderSnapshotDigest, recordDigest: stored.recordDigest, editedAt: editResult.editedAt,
          }),
          entityVersion: editResult.entityVersion, ...(disp.diffBaseChanged ? { previousBody: disp.diffBase } : {}),
        };
        await hydrateInlineChannelMediaAttachments(messages, { requestId, spaceId, channelId, messages: [editedMessage] });
        const reanchoredCommentMessages = disp.bodyChanged
          ? await reanchorTargetInlineComments(authorityDatabase, {
              requestId, spaceId, channelId, targetMessageId: messageId,
              targetParentMessageId: typeof candidate.parentMessageId === "string" ? candidate.parentMessageId : null,
              previousBody: bundle.body, nextBody: body, editedAt: typeof editResult.editedAt === "string" ? editResult.editedAt : editedAt,
            })
          : [];
        const se = shieldJson(editResult), sc = shieldJson(candidate), sm = shieldJson(editedMessage), spb = shieldText(bundle.body);
        const envelope = parseShielded<Record<string, unknown>>(
          mbt.buildEditMutationEnvelopeJson(se.json, sc.json, sm.json, spaceId, spb.text),
          se.shielded || sc.shielded || sm.shielded || spb.shielded,
        );
        return {
          ...envelope, editRouting: editScope, ...(liveRouting !== undefined ? { liveRouting } : {}),
          ...(reanchoredCommentMessages.length > 0 ? { reanchoredCommentMessages } : {}),
        };
      }
      const colShield = shieldJson(input);
      const colPlan = unwrapDecision<Record<string, unknown>>(
        mbt.planCollectionMutationJson(family, actor.kind, actor.id, colShield.json), colShield.shielded,
      );
      if (colPlan.kind === "attachment" && colPlan.action === "add") {
        colPlan.sealedAttachments = Array.isArray(input.sealedAttachments) ? (input.sealedAttachments as Record<string, unknown>[]) : undefined;
      }
      return await messages.mutateCollection({
        ...base, ...(colPlan as unknown as Omit<Parameters<PostgresMessageRepository["mutateCollection"]>[0], keyof typeof base>),
      } as Parameters<PostgresMessageRepository["mutateCollection"]>[0]);
    } catch (error) {
      if (mbt.shouldRetryMessageMutationConflict(
        explicitExpectedVersion, error instanceof MessageAuthorityError,
        error instanceof MessageAuthorityError ? error.code : "", attempt, maxAttempts,
      )) continue;
      throw error;
    }
  }
  throw new MessageAuthorityError("message_version_conflict", 409, "Block version changed");
}

export type PostgresDocumentPatchPlannedOperation = Exclude<ChunkMutationOp, { readonly kind: "append" }>;
export interface PostgresApplyDocumentPatchBatchInput {
  readonly commandId?: string; readonly channelId: string; readonly operations: readonly PostgresDocumentPatchPlannedOperation[];
  readonly actorSnapshot?: Record<string, unknown>; readonly principal: AuthorityPrincipal;
  readonly expectedContentRevision?: number; readonly settledClearProofOpIds?: readonly string[];
  readonly forceRecordBlockRevision?: boolean; readonly launch?: boolean; readonly invocationSelections?: unknown;
}
interface PreparedPatchCandidateEntry {
  readonly candidate: Record<string, unknown>; readonly stored?: ReturnType<typeof postgresPreparedMessage>; readonly previousBody?: string;
}

async function prepareDocumentPatchOperations(
  env: Env,
  input: {
    readonly spaceId: string; readonly channelId: string; readonly actor: MessagePrincipal;
    readonly operations: readonly PostgresDocumentPatchPlannedOperation[]; readonly actorSnapshot?: Record<string, unknown>;
    readonly forceRecordBlockRevision?: boolean; readonly launch?: boolean; readonly invocationSelections?: unknown;
    readonly loadCandidate: (messageId: string, family: "edit-message" | "block-undo" | "recall-message") => Promise<Record<string, unknown>>;
    readonly loadCandidates?: (entries: readonly { messageId: string; family: "edit-message" | "block-undo" | "recall-message" }[]) => Promise<Map<string, Record<string, unknown>>>;
  },
): Promise<{ readonly preparedOps: PostgresDocumentPatchOperation[]; readonly candidateByMessageId: Map<string, PreparedPatchCandidateEntry> }> {
  const { spaceId, channelId, actor, actorSnapshot, forceRecordBlockRevision } = input;
  const preparedOps: PostgresDocumentPatchOperation[] = [];
  const candidateByMessageId = new Map<string, PreparedPatchCandidateEntry>();
  const targetSpecs = callMbtDec<Array<{ messageId: string; family: "edit-message" | "block-undo" | "recall-message" }>>(
    mbt.planDocumentPatchTargetsJson, input.operations,
  );
  const preloadedCandidates = input.loadCandidates ? await input.loadCandidates(targetSpecs) : undefined;

  for (let i = 0; i < input.operations.length; i += 1) {
    const op = input.operations[i]!, { messageId, family } = targetSpecs[i]!;
    const candidate = preloadedCandidates?.get(messageId) ?? (await input.loadCandidate(messageId, family));
    const expectedEntityVersion = Number(candidate.entityVersion);
    if (op.kind === "edit") {
      const preparedEdit = await prepareEditedCandidate(env, {
        spaceId, channelId, messageId, actor, candidate, expectedEntityVersion, family: "edit-message",
        incomingBody: op.nextBody, baseBody: op.previousBody, ...(actorSnapshot ? { actorSnapshot } : {}),
      });
      const addedCount = preparedEdit.body !== preparedEdit.bundle.body ? addedSummonTexts(preparedEdit.bundle.body, preparedEdit.body).length : 0;
      const editPlan = JSON.parse(mbt.planDocumentPatchEditOpJson(
        actor.kind, input.launch !== false, input.operations.length, input.invocationSelections !== undefined,
        preparedEdit.body === preparedEdit.incomingBody, shieldText(preparedEdit.bundle.body).text, shieldText(preparedEdit.body).text,
        addedCount, forceRecordBlockRevision === true, preparedEdit.recordBlockRevision,
      )) as { bodyChanged: boolean; includeInvocationSelections: boolean; launchOnEdit: boolean; recordBlockRevision: boolean };
      preparedOps.push({
        kind: "edit", messageId, expectedEntityVersion, editedAt: preparedEdit.editedAt, prepared: preparedEdit.stored,
        recordBlockRevision: editPlan.recordBlockRevision, previousBody: preparedEdit.bundle.body, nextBody: preparedEdit.body,
        ...(op.nextAttachments !== undefined ? { nextAttachments: op.nextAttachments } : {}),
        wakeMentionScope: !editPlan.bodyChanged ? null : canonicalEditWakeMentionScope(
          effectiveEditMentionScope({ body: preparedEdit.body, from: { kind: candidate.senderKind } }, preparedEdit.bundle.body),
        ),
        ...(preparedEdit.editedBy ? { editedBy: preparedEdit.editedBy } : {}),
        ...(editPlan.launchOnEdit ? { launch: true } : {}),
        ...(editPlan.launchOnEdit && editPlan.includeInvocationSelections ? { invocationSelections: input.invocationSelections } : {}),
      });
      candidateByMessageId.set(messageId, { candidate, stored: preparedEdit.stored, previousBody: preparedEdit.bundle.body });
    } else if (op.kind === "restore") {
      const restoredAt = new Date().toISOString();
      const sc = shieldJson(candidate), sas = actorSnapshot ? shieldJson(actorSnapshot) : { json: "", shielded: false };
      const rf = parseShielded<{
        senderKind: string; senderId: string; messageKind: string; sentAt: string;
        senderSnapshot: Record<string, unknown>; recordBlockRevision: boolean;
      }>(
        mbt.planDocumentPatchRestoreFieldsJson(
          sc.json, actor.kind, actor.id, sas.json, JSON.stringify(XMATRIX_MESSAGE_SENDER_SNAPSHOT),
          restoredAt, forceRecordBlockRevision === true, isBlockRevisionsEnabled(env, spaceId),
        ),
        sc.shielded || sas.shielded,
      );
      const stored = postgresPreparedMessage(await prepareRelayV2MessageRecord({
        messageId, channelId, timelineSequence: Number(candidate.sequence), senderKind: rf.senderKind, senderId: rf.senderId,
        messageKind: rf.messageKind, payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
        entityVersion: expectedEntityVersion + 1, sentAt: rf.sentAt, editedAt: restoredAt, body: op.nextBody, senderSnapshot: rf.senderSnapshot,
      }));
      preparedOps.push({
        kind: "restore", messageId, expectedEntityVersion, editedAt: restoredAt, prepared: stored,
        transactionClearProofOpId: op.transactionClearProofOpId, recordBlockRevision: rf.recordBlockRevision,
        previousBody: null, nextBody: op.nextBody, ...(op.nextAttachments !== undefined ? { nextAttachments: op.nextAttachments } : {}),
      });
      candidateByMessageId.set(messageId, { candidate, stored, previousBody: "" });
    } else {
      const preparedRecall = prepareTombstoneCandidate(env, spaceId, actor, candidate, messageId);
      const recallPlan = unwrapDecision<{ recordBlockRevision: boolean }>(mbt.planDocumentPatchRecallOp(
        expectedEntityVersion, op.expectedEntityVersion !== undefined, op.expectedEntityVersion ?? 0,
        forceRecordBlockRevision === true, preparedRecall.recordBlockRevision,
      ));
      let recallPreviousBody = preparedRecall.previousBody;
      if (!recallPreviousBody && typeof candidate.payloadBundleBase64 === "string" && candidate.payloadBundleBase64) {
        try { recallPreviousBody = decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(candidate.payloadBundleBase64)).body; }
        catch { recallPreviousBody = null; }
      }
      preparedOps.push({
        kind: "recall", messageId, expectedEntityVersion,
        ...(preparedRecall.escalatedAuthorOnly ? { escalatedAuthorOnly: true } : {}),
        redactedContentHash: REDACTED_CONTENT_HASH, ...(op.clearAttachments === true ? { clearAttachments: true } : {}),
        recordBlockRevision: recallPlan.recordBlockRevision,
        ...(recallPlan.recordBlockRevision && recallPreviousBody !== undefined ? { previousBody: recallPreviousBody } : {}),
      });
      candidateByMessageId.set(messageId, { candidate });
    }
  }
  return { preparedOps, candidateByMessageId };
}

export async function postgresPrepareAndCommitDocumentPatchInTx(
  env: Env, transaction: DatabaseTransaction,
  context: {
    readonly requestId: string; readonly commandId: string; readonly requestDigest: string; readonly spaceId: string;
    readonly channelId: string; readonly actor: MessagePrincipal; readonly messages: PostgresMessageRepository;
    readonly authorityDatabase?: AuthorityDatabase;
  },
  input: PostgresApplyDocumentPatchBatchInput,
): Promise<Record<string, unknown>> {
  const { commandId, requestDigest, spaceId, channelId, actor, messages } = context;
  const actorSnapshot = plainRecord(input.actorSnapshot);
  // Lock the Channel and content counter FOR UPDATE before locking target messages
  // so applyDocumentPatchBatchInTx never upgrades a shared Channel lock (XMATRIX-HUB-KF).
  const lockedContentRevision = input.expectedContentRevision !== undefined && typeof messages.lockDocumentRevisionInTx === "function"
    ? await messages.lockDocumentRevisionInTx(transaction, spaceId, channelId)
    : undefined;
  const channelCapability = input.expectedContentRevision === undefined && actor.kind === "user" && (
    input.invocationSelections !== undefined
    || (input.launch !== false && input.operations.some((op) => op.kind === "edit" && addedSummonTexts("", op.nextBody).length > 0))
  ) ? "runtime_new_work" as const : undefined;
  const { preparedOps, candidateByMessageId } = await prepareDocumentPatchOperations(env, {
    spaceId, channelId, actor, operations: input.operations, ...(actorSnapshot ? { actorSnapshot } : {}),
    forceRecordBlockRevision: input.forceRecordBlockRevision,
    ...(input.launch !== undefined ? { launch: input.launch } : {}),
    ...(input.invocationSelections !== undefined ? { invocationSelections: input.invocationSelections } : {}),
    loadCandidate: (messageId, family) => messages.mutationCandidateInTx(transaction, {
      spaceId, channelId, messageId, principal: actor, family, lock: true, includeDeleted: false,
      ...(channelCapability ? { channelCapability } : {}),
    }),
    ...(typeof messages.mutationCandidatesInTx === "function"
      ? { loadCandidates: (entries) => messages.mutationCandidatesInTx(transaction, {
          spaceId, channelId, entries, principal: actor, lock: true,
          ...(channelCapability ? { channelCapability } : {}),
        }) }
      : {}),
  });
  const committed = await messages.applyDocumentPatchBatchInTx(transaction, {
    commandId, requestDigest, spaceId, channelId, principal: actor, operations: preparedOps,
    ...(input.expectedContentRevision !== undefined ? { expectedContentRevision: input.expectedContentRevision } : {}),
    ...(lockedContentRevision !== undefined ? { lockedContentRevision } : {}),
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
          ...postgresProductMessage({
            ...entry.candidate, recalledAt: null, payloadBundleBase64: entry.stored.payloadBundleBase64,
            bodyHash: entry.stored.bodyHash, senderSnapshotDigest: entry.stored.senderSnapshotDigest,
            recordDigest: entry.stored.recordDigest, editedAt: opResult.editedAt,
          }),
          entityVersion: opResult.entityVersion, ...(Array.isArray(opResult.attachments) ? { attachments: opResult.attachments } : {}),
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
    { inlineChannelMediaSizes: ({ spaceId: sid, channelId: cid, contentHashes }) => messages.inlineChannelMediaSizesInTx(transaction, { spaceId: sid, channelId: cid, contentHashes }) },
    { requestId: context.requestId, spaceId, channelId, messages: editedMessages.map((e) => e.message) },
  );
  return { ...receipt, fanoutSpaceId: spaceId, editedMessages, tombstoneMessages, ...(liveRouting !== undefined ? { liveRouting } : {}) };
}

function movedProductUpdate(row: unknown, actorSnapshot: Record<string, unknown> | undefined, afterMessageId?: string): Record<string, unknown> | undefined {
  const recordRow = plainRecord(row);
  if (!recordRow) return undefined;
  const sp = shieldJson(postgresProductMessage(recordRow));
  const sas = actorSnapshot ? shieldJson(actorSnapshot) : { json: "", shielded: false };
  const sa = afterMessageId ? shieldText(afterMessageId) : { text: undefined, shielded: false };
  return parseShielded<Record<string, unknown> | null>(
    mbt.buildMovedProductUpdateJson(sp.json, JSON.stringify(recordRow.entityVersion ?? null), sas.json, sa.text),
    sp.shielded || sas.shielded || sa.shielded,
  ) ?? undefined;
}

export async function postgresMessageMove(
  env: Env, kind: "move-message" | "revert-message-move", input: Record<string, unknown>, dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const ctx = await postgresMessageCommandContextFromInput(env, input, "message-move", dependencies);
  const sa = shieldJson(ctx.actor), si = shieldJson(input);
  const movePlan = unwrapDecision<{
    messageId: string; actorSnapshot?: Record<string, unknown>; expectedEntityVersion?: number;
    afterMessageId?: string; underMessageId?: string; digestPayload: Record<string, unknown>;
  }>(mbt.planMessageMoveJson(kind, ctx.channelId, sa.json, si.json), sa.shielded || si.shielded);
  const requestDigest = await sha256Hex(canonicalJson(movePlan.digestPayload));
  const moveScope = {
    requestId: ctx.requestId, commandId: ctx.commandId, requestDigest, spaceId: ctx.spaceId, channelId: ctx.channelId,
    messageId: movePlan.messageId, principal: ctx.actor, actorSnapshot: movePlan.actorSnapshot,
    ...(movePlan.expectedEntityVersion !== undefined ? { expectedEntityVersion: movePlan.expectedEntityVersion } : {}),
  };
  const committed = kind === "move-message"
    ? await ctx.messages.moveMessage({
        ...moveScope,
        ...(movePlan.afterMessageId !== undefined ? { afterMessageId: movePlan.afterMessageId } : {}),
        ...(movePlan.underMessageId !== undefined ? { underMessageId: movePlan.underMessageId } : {}),
      })
    : await ctx.messages.revertMessageMove(moveScope);
  const { movedRow, movedChildRows, ...receipt } = committed;
  const movedMessage = movedProductUpdate(movedRow, movePlan.actorSnapshot, typeof committed.afterMessageId === "string" ? committed.afterMessageId : undefined);
  const movedChildren = Array.isArray(movedChildRows)
    ? movedChildRows.map((c) => movedProductUpdate(c, movePlan.actorSnapshot)).filter((e): e is Record<string, unknown> => Boolean(e))
    : [];
  return { ...receipt, ...(movedMessage ? { movedMessage } : {}), ...(movedChildren.length > 0 ? { movedChildren } : {}) };
}

export async function postgresMessageMoves(
  env: Env, input: { channelId: string; messageId: string; principal: AuthorityPrincipal; limit?: number },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const { requestId, channelId, spaceId, actor, messages } = await postgresMessageQueryContextFromDependencies(
    env, { channelId: input.channelId, principal: input.principal }, "message-moves", dependencies,
  );
  const moves = await messages.listMessageMoves({
    requestId, spaceId, channelId, messageId: bounded(input.messageId, "messageId"), principal: actor,
    ...(input.limit !== undefined ? { limit: input.limit } : {}),
  });
  return { channelId, messageId: input.messageId, moves };
}

async function updateEditableRelayMessage<
  TPlan extends { unchanged?: boolean; body?: string; residual?: Record<string, unknown>; digestPayload?: Record<string, unknown> },
>(
  env: Env,
  input: {
    commandId?: string; channelId: string; messageId: string; principal: AuthorityPrincipal; family: MessageEditFamily;
    bumpContentRevision?: boolean; validateCandidate: (candidate: Record<string, unknown>) => void;
    plan: (candidate: Record<string, unknown>, bundle: ReturnType<typeof decodeRelayV2MessagePayloadBundle>) => TPlan;
  },
  dependencies: PostgresMessageDependencies,
): Promise<{ plan: TPlan; unchanged: boolean; receipt: Record<string, unknown>; editedMessage?: Record<string, unknown> } | null> {
  const { commandId, actor, requestId, channelId, spaceId, messages } =
    await postgresMessageCommandContextFromInput(env, input, input.family, dependencies);
  const messageId = bounded(input.messageId, "messageId");
  let candidate: Record<string, unknown>;
  try {
    candidate = await messages.mutationCandidate({ requestId, spaceId, channelId, messageId, principal: actor, family: input.family });
  } catch (error) {
    if (error instanceof MessageAuthorityError && error.code === "message_not_found") return null;
    throw error;
  }
  input.validateCandidate(candidate);
  const bundle = decodeLocalPayloadBundle(candidate), sequence = Number(candidate.sequence), expectedEntityVersion = Number(candidate.entityVersion);
  const plan = input.plan(candidate, bundle);
  if (plan.unchanged) return { plan, unchanged: true, receipt: { messageId, channelId, sequence, entityVersion: expectedEntityVersion, unchanged: true } };
  const editedAt = new Date().toISOString();
  const stored = postgresPreparedMessage(await prepareUpdatedRelayRecord(candidate, {
    messageId, channelId, expectedEntityVersion, editedAt, body: plan.body ?? "", senderSnapshot: bundle.senderSnapshot, residual: plan.residual,
  }));
  const requestDigest = await sha256Hex(canonicalJson(JSON.parse(JSON.stringify({ family: input.family, messageId, ...plan.digestPayload }))));
  const receipt = await messages.updatePrepared({
    requestId, commandId, requestDigest, spaceId, channelId, messageId, expectedEntityVersion, principal: actor,
    editedAt, prepared: stored, family: input.family, recordBlockRevision: false,
    ...(input.bumpContentRevision === false ? { bumpContentRevision: false } : {}),
  });
  return {
    plan, unchanged: Number(receipt.entityVersion) <= expectedEntityVersion, receipt,
    editedMessage: {
      ...postgresProductMessage({
        ...candidate, payloadBundleBase64: stored.payloadBundleBase64, bodyHash: stored.bodyHash,
        senderSnapshotDigest: stored.senderSnapshotDigest, recordDigest: stored.recordDigest, editedAt: receipt.editedAt,
      }),
      entityVersion: receipt.entityVersion,
    },
  };
}

async function updateRelayMessageReceipt(
  env: Env, input: Parameters<typeof updateEditableRelayMessage>[1], dependencies: PostgresMessageDependencies,
): Promise<Record<string, unknown> | null> {
  const updated = await updateEditableRelayMessage(env, input, dependencies);
  return !updated ? null : updated.unchanged ? updated.receipt : { ...updated.receipt, editedMessage: updated.editedMessage };
}

export async function postgresMessageUpdateWorkActivity(
  env: Env,
  input: { commandId?: string; channelId: string; messageId: string; principal: AuthorityPrincipal; activity: Extract<ChannelActivity, { kind: "work" }> },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown> | null> {
  return updateRelayMessageReceipt(env, {
    ...input, family: "work-activity-update", bumpContentRevision: input.activity.inProgress !== true, validateCandidate() {},
    plan(candidate, bundle) {
      const existing = channelActivityOf(bundle.residual?.appMetadata);
      const se = existing ? shieldJson(existing) : { json: "", shielded: false }, sn = shieldJson(input.activity);
      const sr = bundle.residual ? shieldJson(bundle.residual) : { json: "", shielded: false };
      const res = unwrapDecision<{ unchanged: boolean; residual?: Record<string, unknown> }>(
        mbt.planWorkActivityUpdateJson(
          String(candidate.messageKind ?? ""), Boolean(candidate.recalledAt), se.json, sn.json, sr.json,
          Object.prototype.hasOwnProperty.call(bundle, "residual"),
        ),
        se.shielded || sn.shielded || sr.shielded,
      );
      return res.unchanged ? { unchanged: true } : { unchanged: false, body: channelActivityLine(input.activity), residual: res.residual, digestPayload: { activity: input.activity } };
    },
  }, dependencies);
}

export async function postgresMessageUpdateSystemNotice(
  env: Env,
  input: {
    commandId?: string; channelId: string; messageId: string; principal: AuthorityPrincipal;
    source: string; instanceId: string; body: string; appMetadata: Record<string, unknown>;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown> | null> {
  return updateRelayMessageReceipt(env, {
    ...input, family: "system-notice-update", bumpContentRevision: false, validateCandidate() {},
    plan(candidate, bundle) {
      const sbb = shieldText(bundle.body), snb = shieldText(input.body), sm = shieldJson(input.appMetadata);
      const sbr = bundle.residual ? shieldJson(bundle.residual) : { json: "", shielded: false };
      const res = unwrapDecision<{ unchanged: boolean; body?: string; appMetadata?: Record<string, unknown>; residual?: Record<string, unknown> }>(
        mbt.planSystemNoticeUpdateJson(
          String(candidate.messageKind ?? ""), Boolean(candidate.recalledAt), sbb.text, sbr.json,
          Object.prototype.hasOwnProperty.call(bundle, "residual"), input.source, input.instanceId, snb.text, sm.json,
        ),
        sbb.shielded || sbr.shielded || snb.shielded || sm.shielded,
      );
      return res.unchanged ? { unchanged: true } : { unchanged: false, body: res.body, residual: res.residual, digestPayload: { body: res.body, appMetadata: res.appMetadata } };
    },
  }, dependencies);
}

export interface ChannelEvaluationTraceUpsertInput {
  readonly commandId?: string; readonly channelId: string; readonly evaluationId: string; readonly subjectBlockId?: string | null;
  readonly actorInstanceId: string; readonly actorName: string; readonly principal: AuthorityPrincipal;
  readonly turn: { readonly turnId: string; readonly startedAt: string; readonly endedAt: string; readonly steps: readonly WorkActivityStep[]; readonly inProgress?: true };
}

async function withEvaluationTraceContext<T>(
  env: Env, input: { readonly channelId: string; readonly principal: AuthorityPrincipal; readonly requestId: string },
  dependencies: PostgresMessageDependencies,
  work: (ctx: { readonly requestId: string; readonly spaceId: string; readonly channelId: string; readonly principal: MessagePrincipal; readonly repo: PostgresBlockEvaluationTraceRepository }) => Promise<T>,
): Promise<T> {
  const actor = principal(input.principal);
  const { authorityDatabase, channelId, spaceId } = await postgresMessageContext(
    env, input.channelId, input.requestId, dependencies.database ?? database(env), dependencies.requestScoped === true,
  );
  return work({ requestId: input.requestId, spaceId, channelId, principal: actor, repo: new PostgresBlockEvaluationTraceRepository(authorityDatabase) });
}

export async function postgresUpsertChannelEvaluationTrace(
  env: Env, input: ChannelEvaluationTraceUpsertInput, dependencies: PostgresMessageDependencies = {},
): Promise<UpsertBlockEvaluationTraceResult> {
  const plan = unwrapDecision<{ requestId: string; evaluationId: string; actorInstanceId: string; actorName: string }>(
    mbt.planEvaluationTraceUpsertJson(input.commandId ?? crypto.randomUUID(), input.evaluationId, input.actorInstanceId, input.actorName),
  );
  return withEvaluationTraceContext(env, { ...input, requestId: plan.requestId }, dependencies, ({ repo, ...base }) =>
    repo.upsert({ ...base, evaluationId: plan.evaluationId, subjectBlockId: input.subjectBlockId ?? null, actorInstanceId: plan.actorInstanceId, actorName: plan.actorName, turn: input.turn }),
  );
}

export async function postgresSettleChannelEvaluationTracesForInstance(
  env: Env, input: { readonly commandId?: string; readonly channelId: string; readonly actorInstanceId: string; readonly principal: AuthorityPrincipal },
  dependencies: PostgresMessageDependencies = {},
): Promise<BlockEvaluationTraceRecord[]> {
  const requestId = mbt.buildBoundedRequestId("eval-trace-settle", input.commandId ?? crypto.randomUUID(), 200);
  return withEvaluationTraceContext(env, { ...input, requestId }, dependencies, ({ repo, ...base }) =>
    repo.settleRunningForInstance({ ...base, actorInstanceId: bounded(input.actorInstanceId, "actorInstanceId") }),
  );
}

export async function postgresListChannelEvaluationTraces(
  env: Env, input: { channelId: string; principal: AuthorityPrincipal; limit?: number }, dependencies: PostgresMessageDependencies = {},
): Promise<BlockEvaluationTraceRecord[]> {
  const { value } = await runChannelReadWithCachedRoute(
    env, input, "eval-trace-list", dependencies,
    ({ authorityDatabase, requestId, channelId, actor, route }) => new PostgresBlockEvaluationTraceRepository(authorityDatabase).list({
      requestId, spaceId: route.spaceId, channelId, principal: actor,
      placement: { spaceId: route.spaceId, shardId: route.placement.shardId, placementEpoch: route.placement.placementEpoch }, limit: input.limit,
    }),
  );
  return value;
}

export async function postgresMessageUpdateAppFact<
  TMerge extends { body: string; appMetadata: Record<string, unknown>; unchanged?: boolean },
>(
  env: Env,
  input: {
    commandId: string; channelId: string; messageId: string; appAuthorId?: string; xmatrixAuthor?: true;
    principal: AuthorityPrincipal; merge: (existingMetadata: Record<string, unknown> | undefined) => TMerge;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<{ outcome: TMerge; unchanged: boolean; editedMessage?: Record<string, unknown>; receipt: Record<string, unknown> } | null> {
  const isXmatrixAuthor = input.xmatrixAuthor === true, expectedAppAuthorId = input.appAuthorId ?? "github";
  const updated = await updateEditableRelayMessage(env, {
    ...input, family: !isXmatrixAuthor && expectedAppAuthorId === "github" ? "github-fact-update" : "app-fact-update",
    validateCandidate(candidate) {
      unwrapDecision(mbt.validateAppFactCandidate(
        isXmatrixAuthor, expectedAppAuthorId, String(candidate.senderKind ?? ""), String(candidate.senderId ?? ""), Boolean(candidate.recalledAt),
      ));
    },
    plan(_candidate, bundle) {
      const existingMetadata = plainRecord(bundle.residual?.appMetadata), outcome = input.merge(existingMetadata);
      if (outcome.unchanged) return { unchanged: true, outcome };
      const nextAppMetadata = { ...existingMetadata, ...outcome.appMetadata };
      if (!isXmatrixAuthor && !hasValidAppMessagePresentation(nextAppMetadata)) {
        throw new MessageAuthorityError("invalid_app_message_presentation", 400, "App-authored fact updates must preserve a structured presentation");
      }
      return {
        unchanged: false, outcome, body: outcome.body,
        residual: { ...(Object.prototype.hasOwnProperty.call(bundle, "residual") ? bundle.residual : {}), appMetadata: nextAppMetadata },
        digestPayload: { body: outcome.body, appMetadata: outcome.appMetadata },
      };
    },
  }, dependencies);
  return updated ? { outcome: updated.plan.outcome, unchanged: updated.unchanged, receipt: updated.receipt, ...(updated.editedMessage ? { editedMessage: updated.editedMessage } : {}) } : null;
}

export async function postgresMessageSystemAnnotation(
  env: Env, input: { channelId: string; spaceId?: string; messageId: string; namespace: string; annotationId: string; payload: Record<string, unknown> },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown> | null> {
  return postgresMessagePatchSystemAnnotation(env, { ...input, transform: () => input.payload }, dependencies);
}

export async function postgresMessagePatchSystemAnnotation(
  env: Env,
  input: {
    channelId: string; spaceId?: string; messageId: string; namespace: string; annotationId: string;
    transform: (previousPayload: Record<string, unknown> | undefined) => Record<string, unknown> | null;
  },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown> | null> {
  const requestId = `message-system-annotation:${crypto.randomUUID()}`;
  const { channelId, spaceId, messages } = await postgresMessageContext(
    env, input.channelId, requestId, dependencies.database ?? database(env), dependencies.requestScoped === true, input.spaceId,
  );
  const annotation = await messages.patchSystemAnnotation({
    requestId, spaceId, channelId, messageId: input.messageId, namespace: input.namespace, annotationId: input.annotationId, transform: input.transform,
  });
  if (annotation && input.namespace === COMMAND_RESULT_ANNOTATION_NAMESPACE) {
    const receipt = plainRecord(plainRecord(annotation.payload)?.connectorReceipt);
    if (typeof receipt?.appId === "string") {
      await armAppResultRetention(env, spaceId, receipt.appId).catch((error: unknown) =>
        console.warn("App result retention could not be armed", { error: error instanceof Error ? error.message : String(error) }),
      );
    }
  }
  return annotation;
}

function questionnaireRoute(encoded: string | null, fromLedger: boolean) {
  if (!encoded) return undefined;
  const payload = decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(encoded));
  const sm = shieldJson(plainRecord(relayV2MessageRichFieldsFromBundle(payload).appMetadata) ?? null);
  const ss = shieldJson(plainRecord(payload?.senderSnapshot) ?? null);
  return parseShielded<{ targetInstanceId: string; requestKey: string } | null>(
    mbt.extractQuestionnaireRouteJson(sm.json, ss.json, fromLedger), sm.shielded || ss.shielded,
  ) ?? undefined;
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
  const { requestId, channelId, spaceId, messages } = await postgresMessageBackgroundContext(env, input.channelId, "message-questionnaire-settle", dependencies);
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
  env: Env, input: { channelId: string; namespace?: string; annotationId?: string; messageId?: string; afterCreatedAt?: string; principal: AuthorityPrincipal },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const { actor, requestId, channelId, spaceId, messages } = await postgresMessageQueryContextFromDependencies(env, input, "message-annotations", dependencies);
  return messages.listAnnotations({
    requestId, spaceId, channelId, principal: actor, namespace: input.namespace,
    annotationId: input.annotationId, messageId: input.messageId, afterCreatedAt: input.afterCreatedAt,
  });
}

async function postgresMessageBackgroundContext(env: Env, channelId: string, operation: string, dependencies: PostgresMessageDependencies) {
  const requestId = `${operation}:${crypto.randomUUID()}`;
  return { requestId, ...(await postgresMessageContext(env, channelId, requestId, dependencies.database ?? database(env), dependencies.requestScoped === true)) };
}

export async function postgresMessageLiveDeliveryRouting(env: Env, channelId: string, messageId: string, dependencies: PostgresMessageDependencies = {}) {
  const ctx = await postgresMessageBackgroundContext(env, channelId, "message-live-routing", dependencies);
  return ctx.messages.liveDeliveryRouting({ requestId: ctx.requestId, spaceId: ctx.spaceId, channelId: ctx.channelId, messageId });
}

export async function postgresMessageLiveRecipientUserIds(env: Env, channelId: string, dependencies: PostgresMessageDependencies = {}) {
  const ctx = await postgresMessageBackgroundContext(env, channelId, "message-live-recipients", dependencies);
  return ctx.messages.liveRecipientUserIds({ requestId: ctx.requestId, spaceId: ctx.spaceId, channelId: ctx.channelId });
}

export async function postgresMessageLiveAgentPresence(env: Env, channelId: string, dependencies: PostgresMessageDependencies = {}, instanceIds?: readonly string[]) {
  const ctx = await postgresMessageBackgroundContext(env, channelId, "message-live-agent-presence", dependencies);
  return ctx.messages.liveAgentPresence({ requestId: ctx.requestId, spaceId: ctx.spaceId, channelId: ctx.channelId, ...(instanceIds?.length ? { instanceIds } : {}) });
}

export async function postgresMessageLiveAudience(env: Env, channelId: string, dependencies: PostgresMessageDependencies = {}) {
  const ctx = await postgresMessageBackgroundContext(env, channelId, "message-live-audience", dependencies);
  return ctx.messages.liveAudience({ requestId: ctx.requestId, spaceId: ctx.spaceId, channelId: ctx.channelId });
}

export function postgresPageEditTargets(scope: PostgresRequestScope, channelIds: readonly string[]) {
  return new PostgresMessageRepository(scope.database, scope.requestScoped)
    .pageEditTargets(`page-edit-targets:${crypto.randomUUID()}`, channelIds);
}

export async function postgresMessageRepairSenderSnapshots(
  env: Env, input: Record<string, unknown>, dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const { commandId, actor, requestId, channelId, spaceId, messages } =
    await postgresMessageCommandContextFromInput(env, input, "message-sender-repair", dependencies);
  const si = shieldJson(input);
  const plan = unwrapDecision<{
    identity: { agentId: string; agentName: string; instanceId: string; channelInstanceId: string; userId: string };
    instanceLabel: string; requested: Array<{ messageId: string; expectedRecordDigest: string }>;
  }>(mbt.planSenderRepairRequestJson(actor.kind, si.json), si.shielded);
  const prepared = [];
  for (const repair of plan.requested) {
    const candidate = await messages.senderRepairCandidate({ requestId, spaceId, channelId, messageId: repair.messageId, principal: actor });
    const hasLocal = typeof candidate.payloadBundleBase64 === "string";
    const bundle = hasLocal ? decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(candidate.payloadBundleBase64 as string)) : undefined;
    const sex = bundle ? shieldJson(bundle.senderSnapshot) : { json: "", shielded: false };
    const sexp = shieldJson({ ...plan.identity, instanceLabel: plan.instanceLabel, expectedRecordDigest: repair.expectedRecordDigest });
    const repairedSnapshot = unwrapDecision<Record<string, unknown>>(
      mbt.validateSenderRepairCandidateJson(
        String(candidate.senderKind ?? ""), String(candidate.senderId ?? ""), String(candidate.recordDigest ?? ""),
        hasLocal, sex.json, sexp.json,
      ),
      sex.shielded || sexp.shielded,
    );
    const next = await prepareRelayV2MessageRecord({
      messageId: repair.messageId, channelId, timelineSequence: Number(candidate.sequence), senderKind: "agent",
      senderId: plan.identity.agentId, messageKind: String(candidate.messageKind),
      payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION, entityVersion: Number(candidate.entityVersion) + 1,
      sentAt: String(candidate.sentAt), ...(candidate.editedAt ? { editedAt: String(candidate.editedAt) } : {}),
      body: bundle!.body, senderSnapshot: repairedSnapshot,
      ...(Object.prototype.hasOwnProperty.call(bundle!, "residual") ? { residual: bundle!.residual! } : {}),
    });
    prepared.push({
      messageId: repair.messageId, expectedEntityVersion: Number(candidate.entityVersion),
      expectedRecordDigest: repair.expectedRecordDigest, prepared: postgresPreparedMessage(next),
    });
  }
  const requestDigest = await sha256Hex(canonicalJson({ commandId, channelId, identity: plan.identity, repairs: plan.requested }));
  return messages.repairSenderSnapshots({
    requestId, commandId, requestDigest, spaceId, channelId, principal: actor,
    agentId: plan.identity.agentId, repairedAt: new Date().toISOString(), repairs: prepared,
  });
}

export function matchMessageSearchCandidate(candidate: MessageSearchCandidate, needle: string, agentName?: string): MessageSearchHit | null {
  const bundle = candidate.payloadBundleBase64 ? decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(candidate.payloadBundleBase64)) : undefined;
  const body = bundle?.body ?? candidate.legacyBody ?? "", senderSnapshot = bundle?.senderSnapshot;
  const wantedAgent = agentName?.toLocaleLowerCase();
  const agentNameMatched = wantedAgent === undefined ? undefined : ["agentName", "name"].some((k) => {
    const v = senderSnapshot?.[k];
    return typeof v === "string" && v.toLocaleLowerCase() === wantedAgent;
  });
  const senderLabel = ["label", "name", "agentName"].map((k) => senderSnapshot?.[k]).find((v): v is string => typeof v === "string" && v.trim().length > 0) ?? "";
  const sc = shieldJson({
    messageId: candidate.messageId, channelId: candidate.channelId, entityVersion: candidate.entityVersion,
    searchRankSequence: candidate.searchRankSequence, timelineSequence: candidate.timelineSequence, sentAt: candidate.sentAt,
    body, bodyLower: body.toLocaleLowerCase(), senderSnapshot, senderLabelLower: senderLabel.toLocaleLowerCase(),
    attachmentNames: candidate.attachmentNames ?? [], attachmentNamesLower: (candidate.attachmentNames ?? []).map((n) => n.toLocaleLowerCase()),
    ...(agentNameMatched !== undefined ? { agentNameMatched } : {}),
  });
  const sn = shieldText(needle), sa = wantedAgent !== undefined ? shieldText(wantedAgent) : { text: undefined, shielded: false };
  return parseShielded(mbt.matchSearchCandidateJson(sc.json, sn.text, sa.text), sc.shielded || sn.shielded || sa.shielded);
}

export async function postgresMessageSearch(
  env: Env,
  input: { spaceId: string; query: string; resumeToken?: string; principal: AuthorityPrincipal; channelId?: string; from?: { kind: "user"; userId: string } | { kind: "agent"; name: string } },
  dependencies: PostgresMessageDependencies = {},
): Promise<MessageSearchPage> {
  const sq = shieldText(input.query.toLocaleLowerCase());
  const plan = mbt.planMessageSearchQuery(sq.text, Boolean(input.channelId), Boolean(input.from), Boolean(input.resumeToken));
  if (!plan.ok) throw new MessageAuthorityError(plan.errorCode, plan.errorStatus, plan.errorMessage);
  const needle = unshieldText(plan.needle, sq.shielded), agentName = input.from?.kind === "agent" ? input.from.name : undefined;
  const repository = new PostgresMessageRepository(dependencies.database ?? database(env), dependencies.requestScoped === true);
  let beforeRank = input.resumeToken, scanned = 0, lastBatchCount = 0, lastRequested = 0, isInitial = true;
  const results: MessageSearchHit[] = [];
  for (;;) {
    const step = mbt.planSearchLoopStep(scanned, plan.budget, results.length, plan.resultLimit, plan.candidatePageSize, lastBatchCount, lastRequested, isInitial);
    if (!step.continueScan) {
      return step.execution === "proven" ? { results, execution: "proven" }
        : { results, execution: "budget_exhausted", ...(beforeRank ? { resumeToken: beforeRank } : {}) };
    }
    isInitial = false;
    lastRequested = step.nextRequested;
    const candidates = await repository.searchCandidates({
      requestId: `message-search:${crypto.randomUUID()}`, spaceId: bounded(input.spaceId, "spaceId"), principal: principal(input.principal),
      beforeRank, ...(input.channelId ? { channelId: input.channelId } : {}), ...(input.from ? { authorKind: input.from.kind } : {}),
      ...(input.from?.kind === "user" ? { authorId: input.from.userId } : {}), limit: step.nextRequested,
    }).catch((error: unknown) => {
      recordMessageSearchFailure(error, {
        channelFiltered: Boolean(input.channelId), authorFilter: input.from?.kind ?? "none",
        resumed: Boolean(input.resumeToken), cursorPresent: Boolean(beforeRank), scanned, requested: step.nextRequested,
      });
      throw error;
    });
    lastBatchCount = candidates.length;
    for (const candidate of candidates) {
      scanned += 1;
      beforeRank = candidate.searchRankSequence;
      const hit = matchMessageSearchCandidate(candidate, needle, agentName);
      if (hit) results.push(hit);
      if (results.length >= plan.resultLimit) break;
    }
  }
}

export async function postgresBlockHistory(
  env: Env, input: { channelId: string; blockId: string; principal: AuthorityPrincipal; limit?: number },
  dependencies: PostgresMessageDependencies = {},
): Promise<{ blockId: string; channelId: string; homeContainerId: string; currentVersion: number; recalledAt: string | null; revisions: BlockRevisionRecord[] }> {
  const { actor, requestId, channelId, spaceId, messages } = await postgresMessageQueryContextFromDependencies(env, input, "block-history", dependencies);
  if (!isBlockRevisionsEnabled(env, spaceId)) {
    throw new MessageAuthorityError("block_revisions_disabled", 403, "Block revision history is disabled for this Space");
  }
  return messages.listBlockRevisions({
    requestId, spaceId, channelId, blockId: bounded(input.blockId, "blockId"), principal: actor,
    ...(input.limit !== undefined ? { limit: input.limit } : {}),
  });
}

export async function postgresListSettledDocumentOpIds(
  env: Env, input: { channelId: string; blockId: string; principal: AuthorityPrincipal; opIds: readonly string[] },
  dependencies: PostgresMessageDependencies = {},
): Promise<{ blockId: string; channelId: string; currentVersion: number; settledRecoveryOpIds: string[] }> {
  const db = dependencies.database ?? database(env);
  const { actor, requestId, channelId, spaceId } = await postgresMessageQueryContextFromDependencies(env, input, "settled-ops", dependencies);
  return new PostgresDocumentSettledOpsRepository(db).listSettledDocumentOpIds({
    requestId, spaceId, channelId, blockId: bounded(input.blockId, "blockId"), principal: actor, opIds: normalizeDocumentRecoveryOpIds(input.opIds),
  });
}

export async function postgresBlockUndo(
  env: Env,
  input: { commandId: string; channelId: string; blockId: string; principal: AuthorityPrincipal; targetRevision?: number; expectedEntityVersion?: number },
  dependencies: PostgresMessageDependencies = {},
): Promise<Record<string, unknown>> {
  const { commandId, actor, requestId, channelId, spaceId, messages } =
    await postgresMessageCommandContextFromInput(env, input, "block-undo", dependencies);
  const revisionsEnabled = isBlockRevisionsEnabled(env, spaceId), blockId = bounded(input.blockId, "blockId");
  if (!revisionsEnabled) unwrapDecision(mbt.validateBlockUndoPreflight(blockId, false, false, 0, 0, false, 0, false, 0, false, 0, false));
  const preflight = await messages.readBlockUndoTarget({
    requestId, spaceId, channelId, blockId, principal: actor,
    ...(input.targetRevision !== undefined ? { targetRevision: input.targetRevision } : {}),
  });
  const target = preflight.targetRevision;
  unwrapDecision(mbt.validateBlockUndoPreflight(
    blockId, revisionsEnabled, input.expectedEntityVersion !== undefined, Number(input.expectedEntityVersion ?? 0),
    preflight.currentVersion, input.targetRevision !== undefined, input.targetRevision ?? 0, Boolean(target),
    target?.revision ?? 0, Boolean(preflight.currentRevision), preflight.currentRevision?.revision ?? 0,
    Boolean(typeof target?.payloadBundleBase64 === "string" && target.payloadBundleBase64),
  ));
  const candidate = preflight.candidate;
  const targetBundle = decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(target!.payloadBundleBase64 as string));
  let previousBody: string | null = null;
  if (typeof candidate.payloadBundleBase64 === "string" && candidate.payloadBundleBase64) {
    try { previousBody = decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(candidate.payloadBundleBase64)).body; } catch { previousBody = null; }
  }
  const restoredAt = new Date().toISOString();
  const stored = postgresPreparedMessage(await prepareRelayV2MessageRecord({
    messageId: blockId, channelId, timelineSequence: Number(candidate.sequence), senderKind: String(candidate.senderKind),
    senderId: String(candidate.senderId), messageKind: String(candidate.messageKind),
    payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION, entityVersion: preflight.currentVersion + 1,
    sentAt: String(candidate.sentAt), editedAt: restoredAt, body: targetBundle.body, senderSnapshot: targetBundle.senderSnapshot,
    ...(targetBundle.residual === undefined ? {} : { residual: targetBundle.residual }),
  }));
  const requestDigest = await sha256Hex(canonicalJson({
    family: "block-undo", channelId, blockId, targetRevision: target!.revision, expectedEntityVersion: preflight.currentVersion,
  }));
  const result = await messages.undoBlockRevision({
    requestId, commandId, requestDigest, spaceId, channelId, messageId: blockId, expectedEntityVersion: preflight.currentVersion,
    principal: actor, prepared: stored, restoredAt, targetRevisionNumber: target!.revision, previousBody, restoredBody: targetBundle.body,
  });
  return {
    ...result, fanoutSpaceId: spaceId,
    restoredMessage: {
      ...postgresProductMessage({
        ...candidate, payloadBundleBase64: stored.payloadBundleBase64, bodyHash: stored.bodyHash,
        senderSnapshotDigest: stored.senderSnapshotDigest, recordDigest: stored.recordDigest, editedAt: result.editedAt, recalledAt: null,
      }),
      entityVersion: result.entityVersion,
    },
  };
}
