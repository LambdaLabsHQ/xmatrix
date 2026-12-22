import { readThroughSequenceValid, runAttributionIdentityMatches } from "@xmatrix/core-mbt";
import { normalizeDocumentRecoveryOpIds } from "@xmatrix/db";
import {
  AGENT_RUN_PERMISSION_CHANNEL_ATTACHMENTS_WRITE,
  BLOCK_FOLD_METADATA_KEY,
  CHANNEL_BLOCK_YJS_FRAGMENT,
  CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
  CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX,
  ChannelActivityInvalid,
  SPACE_CONNECTOR,
  agentSendSubmissionCanonical,
  callerMessageMetadata,
  channelBlockYjsSocketPath,
  isQuestionnaireAnswerMetadata,
  isVoiceTranscriptBlock,
  messagePublicationEvidence,
  normalizeBlockFold,
  plainRecord,
  sha256Hex,
  summonMentions,
  voiceBlockOf,
  type ChannelAppMention,
  type ChannelAttachment,
  type ChannelBlockYjsTicketResponse,
  type InstanceRecord,
} from "@xmatrix/protocol";
import type { Context, Hono } from "hono";
import { agentInstanceRequiredMessage, channelPeerInstances } from "./agent-launch-context";
import { messageMutationActor, requireAgentRunChannelDelegation } from "./agent-run-channel-delegation";
import type { AuthUser } from "./auth";
import { channelBlockSessionStub } from "./channel-block-session-sync";
import {
  appendChannelMessage,
  channelMessageCommand,
  channelMessageMove,
  channelMessageMoves,
  channelMessageResponse,
  channelMessageResult,
  committedEditCursorSpan,
  committedEditPostCommit,
  committedLiveRouting,
  committedWorkTarget,
  inferAgentRunWorkBlockId,
  scheduleChannelLiveDelivery,
} from "./channel-messages";
import { commandScope } from "./connectors/command-support";
import { applyConnectorSubscription } from "./connectors/subscription-command";
import { parseConnectorSubscription } from "./connectors/subscription-parse";
import { subscribeRunToPullRequest } from "./github-pull-request-subscription";
import { subscribeRunToWorkflowRun, WorkflowRunUrlInvalid } from "./github-workflow-run-subscription";
import { readStoredProfile } from "./human-profile-store";
import { registerChannelInlineCommentRoutes } from "./index-routes-channel-inline-comments";
import { registerChannelSubscriptionRoutes } from "./index-routes-channel-subscriptions";
import {
  actorUserId,
  channelAppMentionsForPublicMessage,
  jsonErrors,
  productCommandId,
  readBoundedRequestBody,
  requireAgentRunPermission,
  requireAuth,
} from "./index-shared";
import { LIVE_RUN_LAUNCH_FIELDS, liveRunIsAdmitted, snapshotLiveRunFromProductGateway } from "./live-run-admission";
import { productMessageSenderPresentation } from "./message-sender-presentation";
import { postgresListSettledDocumentOpIds, postgresReadCollaborativeChannelBlock } from "./postgres-message-authority";
import { crossChannelReplyOrigin } from "./product-cross-channel-reply";
import {
  dispatchProductMessageEditPostCommit,
  dispatchProductMessagePostCommit,
  dispatchProductMessageTombstonePostCommit,
  productMessageControlFinishesBeforeResponse,
  scheduleBestEffortPostCommit,
} from "./product-message-post-commit";
import { cardAnswer, questionnaireAnswerTarget, settledQuestionnaireRefusal } from "./questionnaire-answer";
import { answerQuestionnaireCard } from "./questionnaire-answer-inbox";
import { containsRawSayMarker } from "./raw-say-marker";
import { relayRuntimeCellsForOwners } from "./relay-authority-locator";
import { base64UrlEncodeBytes } from "./relay-v2-primitives";
import { runtimeRepository } from "./runtime-repository";
import { recordChannelBlockAttention } from "./runtime-transport/agent-attention";
import { agentMessagePresentationForLiveBinding, loadLiveAgentPresenceFromRuntime } from "./runtime-transport/agent-presence-snapshot";
import { SPACE_SUBSCRIPTIONS } from "./space-flow-subscription";
import { getChannel } from "./space-reads";
import type { Env } from "./types";
import { voiceRequest } from "./voice-handoff";
import { authorizeVoiceHandoff, resolveVoiceFinal } from "./voice-handoff-authority";

type MessageRouteContext = Context<{ Bindings: Env }, "/api/channels/:channelId/messages/:messageId/*">;
type MessageMutation = Exclude<Awaited<ReturnType<typeof messageMutationContext>>, Response>;

const ALLOWED_MESSAGE_FIELDS = new Set([
  "afterMessageId", "awaitsResponse", "invocationSelections", "finalReplyExecutionId",
  "appMentions", "launch", "attachments", "body", "clientMessageId", "fold",
  "voiceHandoff", "metadata", "readThroughSequence", "replyToMessageId",
  "senderAgentId", "senderAgentInstanceId", "senderAgentName", "senderExecutionKey",
  "senderRunId", "summonIntents", "underMessageId",
]);

const NO_STORE = { "cache-control": "no-store" };
const PRIVATE_NO_STORE = { "cache-control": "private, no-store" };

function errJson(
  c: Context<{ Bindings: Env }>,
  error: string,
  status: 400 | 403 | 404 | 409 | 426 | 503 = 400,
  code?: string,
): Response {
  return c.json({ error, ...(code ? { code } : {}) }, status);
}

function readBodyObj<T extends Record<string, unknown>>(c: Context<{ Bindings: Env }>): Promise<T> {
  return c.req.json().catch(() => ({})) as Promise<T>;
}

function waitUntilOrIgnore(c: Context<{ Bindings: Env }>, task: Promise<unknown>): void {
  try { c.executionCtx.waitUntil(task); } catch { /* no ExecutionContext outside Workers */ }
}

async function messageMutationContext(c: MessageRouteContext) {
  const channelId = c.req.param("channelId");
  const messageId = c.req.param("messageId");
  const authUser = await requireAuth(c.req.raw, c.env);
  const actor = await messageMutationActor(c.env, authUser, channelId);
  if (actor instanceof Response) return actor;
  return { ...actor, authUser, channelId, messageId };
}

function mutationMessageResponse(
  c: MessageRouteContext,
  mutation: MessageMutation,
  receipt: Record<string, unknown>,
  content: Record<string, unknown>,
): Response {
  const { messageId, channelId, from } = mutation;
  return c.json({ ok: true, message: { messageId, channelId, sequence: receipt.sequence, from, ...content } });
}

function parsePlacementAnchorId(value: unknown): string | undefined | null {
  if (value === undefined) return undefined;
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= 300 ? value.trim() : null;
}

function parsePlacementAnchors(
  body: { afterMessageId?: unknown; underMessageId?: unknown },
  requireOne: boolean,
): { ok: true; afterMessageId?: string; underMessageId?: string } | { ok: false; error: string } {
  const afterMessageId = parsePlacementAnchorId(body.afterMessageId);
  if (afterMessageId === null) return { ok: false, error: "afterMessageId must be a non-empty bounded string" };
  const underMessageId = parsePlacementAnchorId(body.underMessageId);
  if (underMessageId === null) return { ok: false, error: "underMessageId must be a non-empty bounded string" };
  if (afterMessageId !== undefined && underMessageId !== undefined) {
    return { ok: false, error: "afterMessageId and underMessageId cannot both be set" };
  }
  if (requireOne && afterMessageId === undefined && underMessageId === undefined) {
    return { ok: false, error: "Exactly one of afterMessageId or underMessageId is required" };
  }
  return { ok: true, afterMessageId, underMessageId };
}

function parseExpectedEntityVersion(value: unknown): { ok: true; value?: number } | { ok: false; error: string } {
  if (value === undefined || value === null || value === "") return { ok: true };
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 1
      ? { ok: true, value }
      : { ok: false, error: "expectedEntityVersion must be a positive integer" };
  }
  if (typeof value === "string" && /^[1-9][0-9]*$/u.test(value)) {
    const parsed = Number(value);
    if (Number.isSafeInteger(parsed) && parsed >= 1) return { ok: true, value: parsed };
  }
  return { ok: false, error: "expectedEntityVersion must be a positive integer" };
}

function moveActorSnapshot(mutation: MessageMutation): Record<string, unknown> {
  return { ...mutation.from, ...(mutation.run?.instanceId ? { instanceId: mutation.run.instanceId } : {}) };
}

async function answerCard(
  c: Context<{ Bindings: Env }>,
  auth: AuthUser,
  channelId: string,
  target: ReturnType<typeof cardAnswer>,
): Promise<Response> {
  if (!target) return errJson(c, "Invalid questionnaire answer");
  if (auth.agentRun) return errJson(c, "A person answers their own questionnaire", 403);
  const answered = await answerQuestionnaireCard(c.env, {
    channelId, messageId: target.cardMessageId, answers: target.answers, participant: { kind: "user", id: auth.id },
  });
  if (!answered) return errJson(c, "No such questionnaire card", 404);
  if (!answered.changed) return c.json(settledQuestionnaireRefusal(answered.state), 409);
  return c.json({ ok: true, cardMessageId: target.cardMessageId, questionnaireState: answered.state });
}

interface AttributedAgent {
  agentId: string;
  agentName: string;
  runId: string;
  executionKey: string;
  instanceId: string;
}

async function resolveAttributedAgent(
  c: Context<{ Bindings: Env }>,
  authUser: AuthUser,
  channelId: string,
  body: { senderAgentId?: string; senderRunId?: string; senderExecutionKey?: string; senderAgentInstanceId?: string; senderAgentName?: string },
): Promise<AttributedAgent | Response | undefined> {
  const senderAgentId = typeof body.senderAgentId === "string" ? body.senderAgentId.trim() : "";
  const senderRunId = typeof body.senderRunId === "string" ? body.senderRunId.trim() : "";
  const senderExecutionKey = typeof body.senderExecutionKey === "string" ? body.senderExecutionKey.trim() : "";
  if (!senderAgentId || !senderRunId || !senderExecutionKey) return undefined;
  const runResult = await runtimeRepository(c.env).getRun({
    requestId: crypto.randomUUID(), runId: senderRunId, actorUserId: authUser.id,
  }).catch(() => undefined);
  if (!runResult) return errJson(c, "Sender identity does not match a live Agent run", 403);
  const run = runResult.run as Record<string, unknown>;
  if (!liveRunIsAdmitted(
    snapshotLiveRunFromProductGateway(run),
    { agentId: senderAgentId, channelId, executionKey: senderExecutionKey },
    LIVE_RUN_LAUNCH_FIELDS,
  )) {
    return errJson(c, "Sender identity does not match a live Agent run", 403);
  }
  const attributedInstanceId = typeof run.instanceId === "string" ? run.instanceId.trim() : "";
  if (!attributedInstanceId) return errJson(c, "Agent message requires its exact live Instance identity", 403);
  if (typeof body.senderAgentInstanceId === "string" && body.senderAgentInstanceId.trim()
      && body.senderAgentInstanceId.trim() !== attributedInstanceId) {
    return errJson(c, "Sender identity does not match a live Agent run", 403);
  }
  const runMetadata = plainRecord(run.metadata) ?? {};
  const agentName = (typeof body.senderAgentName === "string" && body.senderAgentName.trim())
    || (typeof runMetadata.agentName === "string" && runMetadata.agentName.trim())
    || attributedInstanceId;
  return {
    instanceId: attributedInstanceId,
    agentId: attributedInstanceId,
    agentName,
    runId: senderRunId,
    executionKey: senderExecutionKey,
  };
}

function agentSenderSnapshot(
  agentId: string,
  agentName: string,
  userId: string,
  email: string,
  instanceId: string,
) {
  return {
    identityId: agentId, kind: "agent", agentId, label: agentName, name: agentName, agentName, email, userId, instanceId,
  };
}

async function resolveLiveAgentSender(
  c: Context<{ Bindings: Env }>,
  principal: NonNullable<AuthUser["agentRun"]>,
  instanceId: string,
  channelId: string,
) {
  const binding = { agentId: principal.agentId, runId: principal.runId, instanceId, channelId };
  const sessions = (await Promise.all(
    relayRuntimeCellsForOwners(c.env, [principal.ownerUserId]).map((cell) =>
      loadLiveAgentPresenceFromRuntime(cell, c.req.url, binding),
    ),
  )).flat();
  return agentMessagePresentationForLiveBinding(sessions, binding)
    ?? agentSenderSnapshot(principal.agentId, principal.agentName, principal.ownerUserId, "", instanceId);
}

/** Channel message append, attachment, reaction, edit and delete routes. */
export function registerChannelMessageRoutes(app: Hono<{ Bindings: Env }>): void {
  const onMessage = (
    method: "get" | "post" | "patch" | "delete",
    path: string,
    handler: (c: MessageRouteContext, mutation: MessageMutation) => Promise<Response>,
  ) => app[method](path, (c) => jsonErrors(c, async () => {
    const mutation = await messageMutationContext(c as unknown as MessageRouteContext);
    return mutation instanceof Response ? mutation : handler(c as unknown as MessageRouteContext, mutation);
  }));

  app.post("/api/channels/:channelId/blocks/:blockId/answer", (c) => jsonErrors(c, async () => {
    const auth = await requireAuth(c.req.raw, c.env);
    const bytes = await readBoundedRequestBody(c.req.raw, 64 * 1024);
    const body = bytes && plainRecord(await new Response(bytes).json().catch(() => null));
    if (!body || Object.keys(body).some((key) => key !== "answers")) return errJson(c, "Expected only answers");
    return answerCard(c, auth, c.req.param("channelId"), cardAnswer(c.req.param("blockId"), body.answers));
  }));

  const append = (
    c: Context<{ Bindings: Env }, "/api/channels/:channelId/messages" | "/api/channels/:channelId/document/append">,
    document: boolean,
  ) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    let rawBody = plainRecord(await c.req.json().catch(() => null));
    if (!rawBody) return errJson(c, "Message request must be a JSON object");
    if (document) {
      const { opId, insertText, afterBlockId, underBlockId, replyToBlockId, ...options } = rawBody;
      if (typeof opId !== "string" || !opId.trim() || typeof insertText !== "string"
          || ["clientMessageId", "body", "afterMessageId", "underMessageId", "replyToMessageId"].some((k) => k in options)) {
        return errJson(c, "Expected a document append with opId and insertText", 400, "invalid_request");
      }
      rawBody = {
        ...options, clientMessageId: opId, body: insertText,
        ...(afterBlockId !== undefined ? { afterMessageId: afterBlockId } : {}),
        ...(underBlockId !== undefined ? { underMessageId: underBlockId } : {}),
        ...(replyToBlockId !== undefined ? { replyToMessageId: replyToBlockId } : {}),
      };
    }
    const unexpected = Object.keys(rawBody).filter((field) => !ALLOWED_MESSAGE_FIELDS.has(field));
    if (unexpected.length > 0) return errJson(c, `Message request contains unexpected fields: ${unexpected.join(", ")}`);
    const body = rawBody as {
      afterMessageId?: unknown; underMessageId?: unknown; awaitsResponse?: unknown; readThroughSequence?: unknown;
      invocationSelections?: unknown; finalReplyExecutionId?: string; body?: string; clientMessageId?: string;
      voiceHandoff?: unknown; replyToMessageId?: string; appMentions?: ChannelAppMention[];
      metadata?: Record<string, unknown>; fold?: unknown; attachments?: unknown; senderAgentId?: string;
      senderAgentName?: string; senderAgentInstanceId?: string; senderRunId?: string; senderExecutionKey?: string;
      launch?: unknown; summonIntents?: unknown;
    };
    const voice = body.voiceHandoff === undefined ? undefined : voiceRequest(rawBody);
    if (body.voiceHandoff !== undefined && (!voice || authUser.agentRun || authUser.mcpApplication)) {
      return errJson(c, "Invalid voice handoff");
    }
    if (isQuestionnaireAnswerMetadata(body.metadata)) {
      return answerCard(c, authUser, channelId, questionnaireAnswerTarget(body.metadata));
    }
    const message = channelAppMentionsForPublicMessage(body.body, body.appMentions);
    const principal = authUser.agentRun;
    if (body.invocationSelections !== undefined && (principal || body.senderAgentId || body.senderAgentInstanceId)) {
      return errJson(c, "Agent invocation selections require a Human caller", 403, "invocation_selection_forbidden");
    }
    if (body.launch !== undefined && typeof body.launch !== "boolean") return errJson(c, "launch must be a boolean");
    const launch = body.launch === true || body.summonIntents !== undefined;
    const transcript = !principal && !body.senderAgentId && body.launch === false && !launch
      && voiceBlockOf(body.metadata) && isVoiceTranscriptBlock({ body: message.body });
    const unaddressed = transcript || launch || typeof body.body !== "string" ? [] : summonMentions(body.body);
    if (unaddressed.length) {
      const readPrincipal = principal
        ? { kind: "agent" as const, id: principal.agentId, agentSpaceId: principal.spaceId }
        : { kind: "user" as const, id: authUser.id };
      const channel = await getChannel(c.env, { channelId, principal: readPrincipal, purpose: "send-refusal" })
        .then((result) => result.channel as { instanceRecords?: InstanceRecord[] })
        .catch(() => null);
      const peers = channelPeerInstances(channel?.instanceRecords, principal?.instanceId ?? undefined);
      return errJson(c, agentInstanceRequiredMessage(unaddressed, peers), 400, "agent_instance_required");
    }
    if (body.awaitsResponse !== undefined && typeof body.awaitsResponse !== "boolean") {
      return errJson(c, "awaitsResponse must be a boolean");
    }
    const placement = parsePlacementAnchors(body, false);
    if (!placement.ok) return errJson(c, placement.error);
    const { afterMessageId, underMessageId } = placement;
    if (!readThroughSequenceValid(body.readThroughSequence)) {
      return errJson(c, "readThroughSequence must be a non-negative safe integer");
    }
    if (body.finalReplyExecutionId !== undefined) {
      if (!principal) return errJson(c, "Final reply requires an authenticated Agent Run", 403);
      if (typeof body.finalReplyExecutionId !== "string"
          || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u.test(body.finalReplyExecutionId)) {
        return errJson(c, "Final reply requires a canonical execution UUID");
      }
    }
    if (body.attachments !== undefined && principal) {
      await requireAgentRunPermission(c.env, authUser, AGENT_RUN_PERMISSION_CHANNEL_ATTACHMENTS_WRITE, undefined);
    }
    if (!runAttributionIdentityMatches({
      hasPrincipal: Boolean(principal),
      agentMatch: !body.senderAgentId || body.senderAgentId === principal?.agentId,
      runMatch: !body.senderRunId || body.senderRunId === principal?.runId,
      execKeyMatch: !body.senderExecutionKey || body.senderExecutionKey === principal?.executionKey,
      instanceMatch: !principal?.instanceId || !body.senderAgentInstanceId || body.senderAgentInstanceId === principal.instanceId,
    })) {
      return errJson(c, "Sender identity does not match the Agent run token", 403);
    }
    const voiceMetadata = voice && !message.appMentions?.length
      ? await authorizeVoiceHandoff(c.env, channelId, authUser.id, voice) : undefined;
    if (voice && !voiceMetadata) return errJson(c, "Voice handoff unavailable for this call or view", 403);
    const voiceReply = principal && body.finalReplyExecutionId && typeof message.body === "string"
      ? await resolveVoiceFinal(c.env, channelId, { kind: "agent", id: principal.agentId, agentSpaceId: principal.spaceId },
        message.body, body.finalReplyExecutionId) : undefined;
    if (voiceReply) message.body = voiceReply.goodbye;

    const messageId = body.clientMessageId?.trim() || crypto.randomUUID();
    const attributedResult = principal ? undefined : await resolveAttributedAgent(c, authUser, channelId, body);
    if (attributedResult instanceof Response) return attributedResult;
    const attributedAgent = attributedResult;

    const appendPrincipal = principal
      ? { kind: "agent" as const, id: principal.agentId }
      : attributedAgent
        ? { kind: "agent" as const, id: attributedAgent.agentId }
        : { kind: "user" as const, id: authUser.id };
    const agentInstanceId = principal ? principal.instanceId || body.senderAgentInstanceId?.trim() : undefined;
    if (principal && !agentInstanceId) return errJson(c, "Agent message requires its exact live Instance identity", 403);
    if ((principal || attributedAgent) && containsRawSayMarker(message.body)) {
      return errJson(
        c,
        "Refusing raw ⟦say⟧ reply markers in message body: write ⟦say⟧ … ⟦/say⟧ directly in your output instead of passing markers to a send command.",
        400,
        "raw_say_marker_in_message_body",
      );
    }
    const normalizedAppendFold = body.fold === undefined || body.fold === null ? undefined : normalizeBlockFold(body.fold, message.body);
    if (body.fold !== undefined && body.fold !== null && !normalizedAppendFold) {
      return errJson(c, "fold must specify defaultCollapsed: true and a non-empty summary");
    }
    const appMetadata = {
      ...callerMessageMetadata(body.metadata),
      ...voiceMetadata,
      ...(transcript ? { xmatrixProvenance: "system_fact" } : {}),
      ...(normalizedAppendFold ? { [BLOCK_FOLD_METADATA_KEY]: normalizedAppendFold } : {}),
      ...(authUser.mcpApplication ? { xmatrixMcpApplication: authUser.mcpApplication } : {}),
      ...(message.appMentions?.length ? { appMentions: message.appMentions } : {}),
    };
    const residual = {
      ...(body.replyToMessageId ? { replyToMessageId: body.replyToMessageId } : {}),
      ...(afterMessageId ? { afterMessageId } : {}),
      ...(Object.keys(appMetadata).length > 0 ? { appMetadata } : {}),
    };
    const senderProfile = !principal && !attributedAgent ? await readStoredProfile(c.env, authUser.id) : null;
    const senderName = senderProfile?.name || authUser.name || authUser.email || authUser.id;
    const senderSnapshot = principal
      ? await resolveLiveAgentSender(c, principal, agentInstanceId!, channelId)
      : attributedAgent
        ? agentSenderSnapshot(attributedAgent.agentId, attributedAgent.agentName, authUser.id, authUser.email, attributedAgent.instanceId)
        : {
            identityId: `user:${authUser.id}`, kind: "user", userId: authUser.id, label: senderName, name: senderName,
            email: authUser.email, avatarUrl: senderProfile ? senderProfile.image ?? undefined : authUser.avatarUrl,
          };
    const appendCommand = {
      commandId: productCommandId(c.req.raw, "append-message", messageId),
      messageId, channelId, body: message.body, principal: appendPrincipal, senderSnapshot,
      ...(afterMessageId ? { afterMessageId } : {}),
      ...(underMessageId ? { underMessageId } : {}),
      ...(body.invocationSelections === undefined ? {} : { invocationSelections: body.invocationSelections }),
      ...(voiceReply ? { finalReplyVoiceAction: voiceReply.voiceAction } : {}),
      ...(body.finalReplyExecutionId === undefined ? {} : { finalReplyExecutionId: body.finalReplyExecutionId }),
      ...(body.awaitsResponse === true ? { awaitsResponse: true } : {}),
      ...(launch ? { launch: true } : {}),
      ...(body.readThroughSequence === undefined ? {} : { readThroughSequence: body.readThroughSequence as number }),
      ...(principal ? { agentRunProof: { runId: principal.runId, executionKey: principal.executionKey, instanceId: agentInstanceId! } } : {}),
      ...(Object.keys(residual).length > 0 ? { residual } : {}),
      ...(body.attachments === undefined ? {} : { attachments: body.attachments }),
    };
    const rawAgentSubmission = principal && agentInstanceId
      ? agentSendSubmissionCanonical({ channelId, messageId, agentId: principal.agentId, runId: principal.runId, instanceId: agentInstanceId }, rawBody)
      : null;
    const agentSendEvidence = rawAgentSubmission === null ? undefined : { agentSendFingerprint: await sha256Hex(rawAgentSubmission) };
    const result = await channelMessageResult(() => appendChannelMessage(c.env, channelId, appendCommand, agentSendEvidence));
    if (!result.ok) return result.response;

    const committed = result.payload;
    const committedSnapshot = plainRecord(committed.senderSnapshot);
    const committedSender = committedSnapshot
      ? productMessageSenderPresentation(committedSnapshot, appendPrincipal.kind, appendPrincipal.id)
      : undefined;
    const committedAttachments = Array.isArray(committed.attachments) ? (committed.attachments as ChannelAttachment[]) : undefined;
    const attachmentField = committedAttachments?.length ? { attachments: committedAttachments } : {};
    const senderAgentId = principal?.agentId || attributedAgent?.agentId;
    const senderAgentName = principal?.agentName || attributedAgent?.agentName;
    const sender = {
      identityId: senderAgentId || `user:${authUser.id}`,
      kind: senderAgentId ? "agent" : "user",
      label: senderAgentName || authUser.name || authUser.email,
      userId: actorUserId(authUser),
      email: authUser.email,
    };
    const committedPlacement = {
      ...(typeof committed.position === "string" ? { position: committed.position } : {}),
      ...(typeof committed.parentMessageId === "string" ? { parentMessageId: committed.parentMessageId } : {}),
      ...(afterMessageId ? { afterMessageId } : {}),
    };
    if (!voice || committed.reused !== true) {
      scheduleChannelLiveDelivery(c.env, (task) => c.executionCtx.waitUntil(task), channelId, {
        channelId, messageId, sequence: Number(committed.sequence), ...committedPlacement,
        ...messagePublicationEvidence(committed), body: message.body ?? "", from: committedSender || sender,
        sentAt: committed.committedAt, clientMessageId: messageId,
        ...(body.replyToMessageId ? { replyToMessageId: body.replyToMessageId } : {}),
        ...(Object.keys(appMetadata).length > 0 ? { metadata: appMetadata } : {}),
        ...attachmentField,
      }, committedLiveRouting(committed));
    }
    let commandRefusals: string[] = [];
    if (!transcript && typeof message.body === "string") {
      const replyOrigin = crossChannelReplyOrigin(committed.replyOrigin);
      const workTarget = committedWorkTarget(committed);
      const postCommit = dispatchProductMessagePostCommit({
        env: c.env, channelId, messageId, body: message.body, actorUserId: actorUserId(authUser),
        senderKind: appendPrincipal.kind, senderId: appendPrincipal.id,
        committedAt: new Date().toISOString(), scheduleBackground: (task) => waitUntilOrIgnore(c, task),
        sequence: Number(committed.sequence),
        ...(agentInstanceId || attributedAgent?.instanceId ? { senderInstanceId: agentInstanceId || attributedAgent?.instanceId } : {}),
        ...((principal?.runId || attributedAgent?.runId) ? { senderRunId: principal?.runId || attributedAgent?.runId } : {}),
        ...(body.launch === false || voice ? { skipFirstMessageAutoStart: true } : {}),
        ...(voice ? { voiceHandoff: true } : {}),
        ...(committed.reused !== true && body.invocationSelections === undefined ? { hasInvocationSelections: false } : {}),
        ...attachmentField,
        ...(replyOrigin ? { replyOrigin } : {}),
        ...(workTarget ? { workTarget } : {}),
        ...(body.finalReplyExecutionId ? { isFinalReply: true } : {}),
      });
      if (voice || productMessageControlFinishesBeforeResponse(message.body)) {
        commandRefusals = (await postCommit).refusals;
      } else {
        c.executionCtx.waitUntil(postCommit.catch(() => undefined));
      }
    }
    if (authUser.agentRun) {
      const writtenLen = (message.body ?? "").length;
      recordChannelBlockAttention(c, authUser.agentRun, channelId, messageId, "writing", { charOffset: writtenLen, charEnd: writtenLen });
    }
    return c.json({
      ...(document ? {
        ok: true, opId: body.clientMessageId, blockId: messageId, newRevision: committed.contentRevision,
        reused: committed.reused === true,
        updatedBlocks: [{
          blockId: messageId, body: message.body ?? "", entityVersion: committed.entityVersion ?? 1,
          sequence: committed.sequence, ...committedPlacement,
        }],
      } : {}),
      message: {
        messageId, channelId, sequence: committed.sequence, ...committedPlacement, ...messagePublicationEvidence(committed),
        changeSeq: committed.changeSeq, clientMessageId: body.clientMessageId?.trim() || undefined,
        from: committedSender || {
          ...sender,
          ...(senderAgentName ? { agentName: senderAgentName } : {}),
          ...(!senderAgentId && authUser.avatarUrl ? { avatarUrl: authUser.avatarUrl } : {}),
        },
        body: message.body ?? "", sentAt: committed.committedAt, replyToMessageId: body.replyToMessageId,
        appMentions: message.appMentions, metadata: voiceMetadata ?? body.metadata,
        ...attachmentField,
      },
      ...(commandRefusals.length ? { commandRefusals } : {}),
    });
  });

  app.post("/api/channels/:channelId/messages", (c) => append(c, false));
  app.post("/api/channels/:channelId/document/append", (c) => append(c, true));

  app.post("/api/channels/:channelId/messages/:messageId/attachments", (c) => jsonErrors(c, async () => {
    const { channelId, messageId } = c.req.param();
    const authUser = await requireAuth(c.req.raw, c.env);
    const runPrincipal = authUser.agentRun
      ? await requireAgentRunPermission(c.env, authUser, AGENT_RUN_PERMISSION_CHANNEL_ATTACHMENTS_WRITE)
      : undefined;
    if (runPrincipal && channelId !== runPrincipal.channelId) {
      await requireAgentRunChannelDelegation(c.env, runPrincipal, [channelId]);
    }
    const body = await readBodyObj<{ attachments?: unknown }>(c);
    return channelMessageResponse(() => channelMessageCommand(c.env, channelId, "message-attachment", {
      commandId: productCommandId(c.req.raw, "message-attachment", `${messageId}:${runPrincipal?.agentId || authUser.id}`),
      channelId, messageId, attachments: body.attachments, actorUserId: actorUserId(authUser),
      principal: runPrincipal
        ? {
            kind: "agent", id: runPrincipal.agentId,
            writeProof: { runId: runPrincipal.runId, instanceId: runPrincipal.instanceId ?? "", executionKey: runPrincipal.executionKey },
          }
        : { kind: "user", id: authUser.id },
    }));
  }));

  const runMessageCommand = (
    c: MessageRouteContext,
    mutation: MessageMutation,
    kind: "message-reaction" | "edit-message" | "delete-message" | "recall-message",
    extra: Record<string, unknown>,
    commandKey?: string,
  ) => channelMessageCommand(c.env, mutation.channelId, kind, {
    commandId: productCommandId(c.req.raw, kind, commandKey),
    channelId: mutation.channelId, messageId: mutation.messageId, principal: mutation.principal, ...extra,
  });

  onMessage("post", "/api/channels/:channelId/messages/:messageId/reactions", async (c, mutation) => {
    const { authUser, messageId, run, principal } = mutation;
    const body = await readBodyObj<{ emoji?: string }>(c);
    return channelMessageResponse(() => runMessageCommand(c, mutation, "message-reaction", {
      emoji: body.emoji, reactorLabel: run ? run.agentName : authUser.name || authUser.email,
      ...(run ? {} : { actorUserId: authUser.id }),
    }, `${messageId}:${principal.id}:${body.emoji || ""}`));
  });

  for (const subscription of [
    {
      path: "pull-requests", subject: "a pull request", command: "pull-request-subscribe", subscribe: subscribeRunToPullRequest,
      invalid: (error: unknown) => error instanceof ChannelActivityInvalid
        ? { error: "A pull request is named by its https://github.com/<owner>/<repo>/pull/<n> URL", code: "invalid_pull_request_url" } : undefined,
    },
    {
      path: "workflow-runs", subject: "a workflow run", command: "workflow-run-subscribe", subscribe: subscribeRunToWorkflowRun,
      invalid: (error: unknown) => error instanceof WorkflowRunUrlInvalid
        ? { error: error.message, code: "invalid_workflow_run_url" } : undefined,
    },
  ]) {
    app.post(`/api/channels/:channelId/${subscription.path}`, (c) => jsonErrors(c, async () => {
      const authUser = await requireAuth(c.req.raw, c.env);
      const channelId = c.req.param("channelId");
      const actor = await messageMutationActor(c.env, authUser, channelId);
      if (actor instanceof Response) return actor;
      const run = actor.run;
      if (!run) return errJson(c, `Subscribing to ${subscription.subject} requires an Agent Run`, 403, "agent_run_required");
      const body = await readBodyObj<{ url?: unknown; underMessageId?: unknown; afterMessageId?: unknown; anchorMessageId?: unknown }>(c);
      const placement = parsePlacementAnchors(
        { afterMessageId: body.afterMessageId, underMessageId: body.underMessageId ?? body.anchorMessageId }, false,
      );
      if (!placement.ok) return errJson(c, placement.error, 400, "invalid_placement_anchor");
      const effectiveUnderMessageId = placement.underMessageId === undefined && placement.afterMessageId === undefined && run.instanceId
        ? await inferAgentRunWorkBlockId(c.env, {
            channelId, instanceId: run.instanceId, principal: { kind: "agent", id: run.agentId, agentSpaceId: run.spaceId },
          })
        : placement.underMessageId;
      try {
        return c.json({
          ok: true,
          ...await subscription.subscribe(c.env, {
            spaceId: run.spaceId, channelId, ownerUserId: run.ownerUserId, url: body.url,
            subscriberInstanceId: run.instanceId, commandId: productCommandId(c.req.raw, subscription.command),
            ...(effectiveUnderMessageId !== undefined ? { underMessageId: effectiveUnderMessageId } : {}),
            ...(placement.afterMessageId !== undefined ? { afterMessageId: placement.afterMessageId } : {}),
          }),
        });
      } catch (error) {
        const invalid = subscription.invalid(error);
        if (!invalid) throw error;
        return c.json(invalid, 400);
      }
    }));
  }

  const handleSpaceFlowSubscription = async (c: Context<{ Bindings: Env }>, forcedEnabled?: boolean) => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    if (!channelId) return errJson(c, "channelId is required", 400, "invalid_channel_id");
    const actor = await messageMutationActor(c.env, authUser, channelId);
    if (actor instanceof Response) return actor;
    const body = await readBodyObj<{ enabled?: unknown; source?: unknown }>(c);
    const enabled = forcedEnabled !== undefined ? forcedEnabled : body.enabled === undefined ? true : body.enabled;
    if (typeof enabled !== "boolean") return errJson(c, "enabled must be a boolean", 400, "invalid_space_flow_subscription");
    const rawSource = typeof body.source === "string" ? body.source.trim().toLowerCase() : "";
    const source = rawSource === "" ? SPACE_CONNECTOR.events!.singleSource! : rawSource;
    if (source !== "flows" && source !== "pages") {
      return errJson(c, "source must be flows or pages", 400, "invalid_space_flow_subscription");
    }
    const action = enabled ? "subscribe" : "unsubscribe";
    const input = {
      env: c.env, channelId, actorUserId: actor.run ? actor.run.ownerUserId : authUser.id,
      messageId: productCommandId(c.req.raw, `space-${source}-${action}`),
      body: `@${SPACE_CONNECTOR.id}:${action}:${source}`,
    };
    const statement = parseConnectorSubscription(SPACE_CONNECTOR, input.body);
    if (!statement?.ok) throw new Error("Invalid built-in subscription");
    const scope = await commandScope(SPACE_CONNECTOR, input);
    if (typeof scope === "string" || (actor.run && actor.run.spaceId !== scope.spaceId)) {
      return errJson(c, "Channel not found", 404, "channel_not_found");
    }
    const result = await applyConnectorSubscription(SPACE_CONNECTOR, input, scope, statement, "", SPACE_SUBSCRIPTIONS);
    if (result.status !== "completed") return errJson(c, result.summary);
    return c.json({ ok: true, enabled, subscription: enabled ? "subscribed" : "unsubscribed", wokenInstanceIds: result.wokenInstanceIds ?? [] });
  };
  app.post("/api/channels/:channelId/space-flows", (c) => jsonErrors(c, () => handleSpaceFlowSubscription(c)));
  app.delete("/api/channels/:channelId/space-flows", (c) => jsonErrors(c, () => handleSpaceFlowSubscription(c, false)));
  registerChannelSubscriptionRoutes(app);

  onMessage("patch", "/api/channels/:channelId/messages/:messageId", async (c, mutation) => {
    const { channelId, messageId, principal } = mutation;
    const body = await readBodyObj<{
      body?: string; baseBody?: unknown; voiceTranscript?: unknown; fold?: unknown;
      expectedEntityVersion?: unknown; sourceExecutionId?: string; invocationSelections?: unknown; recoveryOpIds?: unknown;
    }>(c);
    if (body.fold !== undefined && body.fold !== null && !plainRecord(body.fold)) return errJson(c, "fold must be an object or null");
    const expectedVersion = typeof body.expectedEntityVersion === "number" || body.expectedEntityVersion === undefined
      ? parseExpectedEntityVersion(body.expectedEntityVersion)
      : { ok: false as const, error: "expectedEntityVersion must be a positive integer" };
    if (!expectedVersion.ok) return errJson(c, expectedVersion.error);
    const expectedEntityVersion = expectedVersion.value;
    let recoveryOpIds: readonly string[] = [];
    if (body.recoveryOpIds !== undefined) {
      try { recoveryOpIds = normalizeDocumentRecoveryOpIds(body.recoveryOpIds); }
      catch (error) { return errJson(c, error instanceof Error ? error.message : "recoveryOpIds is invalid"); }
    }
    if (body.voiceTranscript !== undefined && (
      principal.kind !== "user" || typeof body.voiceTranscript !== "string" || body.body !== undefined
      || body.invocationSelections !== undefined || expectedEntityVersion === undefined
    )) {
      return errJson(c, "Invalid voice transcript checkpoint");
    }
    if (principal.kind === "agent" && containsRawSayMarker(body.body)) {
      return errJson(
        c,
        "Refusing raw ⟦say⟧ reply markers in message body: write ⟦say edit:<messageId>⟧ … ⟦/say⟧ directly in your output.",
        400,
        "raw_say_marker_in_message_body",
      );
    }
    const sourceExecutionId = typeof body.sourceExecutionId === "string" && body.sourceExecutionId.trim()
      ? body.sourceExecutionId.trim().slice(0, 300) : undefined;
    const result = await channelMessageResult(() => runMessageCommand(c, mutation, "edit-message", {
      actorSnapshot: moveActorSnapshot(mutation),
      ...(body.voiceTranscript !== undefined ? { voiceTranscript: body.voiceTranscript } : {}),
      ...(body.body !== undefined ? { body: body.body } : {}),
      ...(body.fold !== undefined ? { fold: body.fold } : {}),
      ...(typeof body.baseBody === "string" ? { baseBody: body.baseBody } : {}),
      ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}),
      ...(sourceExecutionId ? { sourceExecutionId } : {}),
      ...(principal.kind === "user" && body.invocationSelections !== undefined ? { invocationSelections: body.invocationSelections } : {}),
      ...(recoveryOpIds.length > 0 ? { recoveryOpIds } : {}),
    }));
    if (!result.ok) return result.response;
    const editPostCommit = committedEditPostCommit(result.payload);
    if (editPostCommit) await scheduleBestEffortPostCommit(c, dispatchProductMessageEditPostCommit({ env: c.env, ...editPostCommit }));
    const committedBody = typeof result.payload.body === "string" ? result.payload.body : typeof body.body === "string" ? body.body.trim() : "";
    const editSpan = committedEditCursorSpan(result.payload) ?? { charOffset: committedBody.length, charEnd: committedBody.length };
    recordChannelBlockAttention(c, mutation.run, channelId, messageId, "editing", editSpan);
    return mutationMessageResponse(c, mutation, result.payload, {
      ...(result.payload.from ? { from: result.payload.from } : {}),
      ...(typeof result.payload.entityVersion === "number" ? { entityVersion: result.payload.entityVersion } : {}),
      ...(typeof result.payload.position === "string" ? { position: result.payload.position } : {}),
      ...(typeof result.payload.parentMessageId === "string" ? { parentMessageId: result.payload.parentMessageId } : {}),
      ...(result.payload.editedBy ? { editedBy: result.payload.editedBy } : {}),
      ...(Array.isArray(result.payload.attachments) ? { attachments: result.payload.attachments } : {}),
      ...(Array.isArray(result.payload.wokenInstanceIds) ? { wokenInstanceIds: result.payload.wokenInstanceIds } : {}),
      ...(Array.isArray(result.payload.settledRecoveryOpIds) ? { settledRecoveryOpIds: result.payload.settledRecoveryOpIds } : {}),
      body: committedBody,
      sentAt: typeof result.payload.sentAt === "string" ? result.payload.sentAt : result.payload.editedAt,
      editedAt: result.payload.editedAt,
    });
  });

  onMessage("get", "/api/channels/:channelId/messages/:messageId/settled-ops", async (c, mutation) => {
    const expanded = (c.req.queries("opIds") ?? []).flatMap((chunk) => chunk.split(",")).map((e) => e.trim()).filter(Boolean);
    let opIds: readonly string[];
    try { opIds = normalizeDocumentRecoveryOpIds(expanded); }
    catch (error) { return errJson(c, error instanceof Error ? error.message : "opIds is invalid"); }
    const result = await channelMessageResult(() =>
      postgresListSettledDocumentOpIds(c.env, { channelId: mutation.channelId, blockId: mutation.messageId, principal: mutation.principal, opIds }),
    );
    return result.ok ? c.json(result.payload, 200, PRIVATE_NO_STORE) : result.response;
  });

  app.post("/api/channels/:channelId/blocks/:blockId/yjs", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    if (authUser.agentRun) {
      return errJson(c, "Agents edit channel blocks through PATCH /messages/:messageId", 403, "agent_yjs_forbidden");
    }
    const channelId = c.req.param("channelId");
    const blockId = c.req.param("blockId");
    const reqBody = await readBodyObj<{ document?: unknown }>(c);
    if (reqBody.document !== undefined && reqBody.document !== CHANNEL_BLOCK_YJS_FRAGMENT) {
      return errJson(c, "This block editor is out of date; reload to keep editing", 409, "channel_block_client_outdated");
    }
    const actor = await messageMutationActor(c.env, authUser, channelId);
    if (actor instanceof Response) return actor;
    const block = await channelMessageResult(async () => ({
      ...await postgresReadCollaborativeChannelBlock(c.env, { channelId, blockId, principal: actor.principal }),
    }));
    if (!block.ok) return block.response;
    const canEdit = block.payload.canEdit === true;
    const entityVersion = Number(block.payload.entityVersion ?? 0);
    const stub = channelBlockSessionStub(c.env, channelId, blockId);
    if (!stub) return errJson(c, "Live block co-editing sessions are unavailable", 503, "channel_block_session_unavailable");
    const ticket = `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll("-", "");
    const registered = await stub.fetch(new Request("https://page-session/internal/channel-block/ticket", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ticket, channelId, blockId, canEdit,
        head: {
          body: typeof block.payload.body === "string" ? block.payload.body : "", entityVersion,
          ...(block.payload.crdtState instanceof Uint8Array ? { document: base64UrlEncodeBytes(block.payload.crdtState) } : {}),
          ...(block.payload.hasAttachments === true ? { hasAttachments: true } : {}),
        },
        principal: { id: authUser.id, label: authUser.name || authUser.email, actorSnapshot: actor.from },
      }),
    }));
    if (!registered.ok) return errJson(c, "Block co-editing session is unavailable", 503, "channel_block_session_unavailable");
    const response: ChannelBlockYjsTicketResponse = {
      protocol: `${CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX}${ticket}`,
      socketPath: channelBlockYjsSocketPath(channelId, blockId),
      canEdit, entityVersion, fragment: CHANNEL_BLOCK_YJS_FRAGMENT, heartbeat: CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
    };
    return c.json(response, 200, NO_STORE);
  }));

  app.get("/ws/channels/:channelId/blocks/:blockId/yjs", async (c) => {
    const protocol = c.req.header("sec-websocket-protocol")?.split(",")[0]?.trim() ?? "";
    if (c.req.header("Upgrade") !== "websocket" || !protocol.startsWith(CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX)) {
      return errJson(c, "Expected a channel block Yjs WebSocket", 426);
    }
    const stub = channelBlockSessionStub(c.env, c.req.param("channelId"), c.req.param("blockId"));
    if (!stub) return errJson(c, "Live block co-editing sessions are unavailable", 503);
    const headers = new Headers(c.req.raw.headers);
    headers.set("x-xmatrix-channel-block-ticket", protocol.slice(CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX.length));
    return stub.fetch(new Request("https://page-session/ws-channel-block", { headers }));
  });

  const executeMove = async (
    c: MessageRouteContext,
    mutation: MessageMutation,
    kind: "move-message" | "revert-message-move",
    rawExpectedVersion: unknown,
    extra?: { afterMessageId?: string; underMessageId?: string },
  ) => {
    const expectedVersion = parseExpectedEntityVersion(rawExpectedVersion ?? c.req.query("expectedEntityVersion"));
    if (!expectedVersion.ok) return errJson(c, expectedVersion.error);
    const { channelId, messageId, principal } = mutation;
    const result = await channelMessageResult(() =>
      channelMessageMove(c.env, channelId, kind, {
        commandId: productCommandId(c.req.raw, kind), channelId, messageId, principal, actorSnapshot: moveActorSnapshot(mutation),
        ...extra,
        ...(expectedVersion.value !== undefined ? { expectedEntityVersion: expectedVersion.value } : {}),
      }),
    );
    if (!result.ok) return result.response;
    recordChannelBlockAttention(c, mutation.run, channelId, messageId, "editing");
    return c.json({ ok: true, ...result.payload });
  };

  onMessage("post", "/api/channels/:channelId/messages/:messageId/move", async (c, mutation) => {
    const rawBody = plainRecord(await c.req.json().catch(() => ({})));
    if (!rawBody) return errJson(c, "Move request must be a JSON object");
    const placement = parsePlacementAnchors(rawBody, true);
    if (!placement.ok) return errJson(c, placement.error);
    return executeMove(c, mutation, "move-message", rawBody.expectedEntityVersion, {
      ...(placement.afterMessageId !== undefined ? { afterMessageId: placement.afterMessageId } : {}),
      ...(placement.underMessageId !== undefined ? { underMessageId: placement.underMessageId } : {}),
    });
  });

  onMessage("post", "/api/channels/:channelId/messages/:messageId/move/revert", async (c, mutation) => {
    const bodyObj = plainRecord(await c.req.json().catch(() => ({}))) ?? {};
    return executeMove(c, mutation, "revert-message-move", bodyObj.expectedEntityVersion);
  });

  onMessage("get", "/api/channels/:channelId/messages/:messageId/moves", async (c, mutation) => {
    const limitParam = c.req.query("limit");
    const limit = limitParam !== undefined ? Number.parseInt(limitParam, 10) : undefined;
    const result = await channelMessageResult(() => channelMessageMoves(c.env, {
      channelId: mutation.channelId, messageId: mutation.messageId, principal: mutation.principal,
      ...(limit !== undefined && Number.isSafeInteger(limit) && limit >= 1 ? { limit } : {}),
    }));
    if (!result.ok) return result.response;
    recordChannelBlockAttention(c, mutation.run, mutation.channelId, mutation.messageId, "reading");
    return c.json(result.payload, 200, PRIVATE_NO_STORE);
  });

  onMessage("delete", "/api/channels/:channelId/messages/:messageId", async (c, mutation) => {
    const { channelId, messageId, principal } = mutation;
    const permanent = c.req.query("permanent") === "true";
    const expectedVersion = parseExpectedEntityVersion(c.req.query("expectedEntityVersion"));
    if (!expectedVersion.ok) return errJson(c, expectedVersion.error);
    const commandKind = permanent ? "delete-message" : "recall-message";
    const result = await channelMessageResult(() => runMessageCommand(
      c, mutation, commandKind,
      expectedVersion.value !== undefined ? { expectedEntityVersion: expectedVersion.value } : {},
    ));
    if (!result.ok) return result.response;
    if (principal.kind === "user") {
      const committedAt = typeof result.payload.committedAt === "string" ? result.payload.committedAt : undefined;
      await scheduleBestEffortPostCommit(c, dispatchProductMessageTombstonePostCommit({
        env: c.env, channelId, messageId, actorUserId: principal.id, ...(committedAt ? { committedAt } : {}),
      }));
    }
    return mutationMessageResponse(c, mutation, result.payload, {
      body: "", sentAt: result.payload.committedAt,
      ...(permanent ? { deletedAt: result.payload.committedAt } : { recalledAt: result.payload.committedAt }),
    });
  });

  registerChannelInlineCommentRoutes(app);
}
