import { base64UrlEncodeBytes } from "./relay-v2-primitives";
import { voiceRequest } from "./voice-handoff";
import { authorizeVoiceHandoff, resolveVoiceFinal } from "./voice-handoff-authority";
import { readThroughSequenceValid, runAttributionIdentityMatches } from "@xmatrix/core-mbt";
import type { Context, Hono } from "hono";
import { runtimeRepository } from "./runtime-repository";
import {
  AGENT_RUN_PERMISSION_CHANNEL_ATTACHMENTS_WRITE,
  SPACE_CONNECTOR,
  agentSendSubmissionCanonical,
  BLOCK_FOLD_METADATA_KEY,
  voiceBlockOf, isVoiceTranscriptBlock,
  isQuestionnaireAnswerMetadata,
  plainRecord,
  callerMessageMetadata,
  CHANNEL_BLOCK_YJS_FRAGMENT,
  CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
  CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX,
  channelBlockYjsSocketPath,
  messagePublicationEvidence,
  normalizeBlockFold,
  sha256Hex,
  summonMentions,
  type ChannelBlockYjsTicketResponse,
} from "@xmatrix/protocol";
import { ChannelActivityInvalid } from "@xmatrix/protocol";
import type { ChannelAppMention, ChannelAttachment, InstanceRecord } from "@xmatrix/protocol";
import { agentInstanceRequiredMessage, channelPeerInstances } from "./agent-launch-context";
import { getChannel } from "./space-reads";
import { SPACE_SUBSCRIPTIONS } from "./space-flow-subscription";
import { commandScope } from "./connectors/command-support";
import { applyConnectorSubscription } from "./connectors/subscription-command";
import { parseConnectorSubscription } from "./connectors/subscription-parse";
import { subscribeRunToPullRequest } from "./github-pull-request-subscription";
import { subscribeRunToWorkflowRun, WorkflowRunUrlInvalid } from "./github-workflow-run-subscription";
import type { Env } from "./types";
import { LIVE_RUN_LAUNCH_FIELDS, liveRunIsAdmitted, snapshotLiveRunFromProductGateway } from "./live-run-admission";
import { type AuthUser } from "./auth";
import { agentMessagePresentationForLiveBinding, loadLiveAgentPresenceFromRuntime } from "./runtime-transport/agent-presence-snapshot";
import { recordChannelBlockAttention } from "./runtime-transport/agent-attention";
import { relayRuntimeCellsForOwners } from "./relay-authority-locator";
import { requireAgentRunChannelDelegation } from "./agent-run-channel-delegation";
import { dispatchProductMessageEditPostCommit, dispatchProductMessagePostCommit, dispatchProductMessageTombstonePostCommit, productMessageControlFinishesBeforeResponse, scheduleBestEffortPostCommit } from "./product-message-post-commit";
import { productMessageSenderPresentation } from "./message-sender-presentation";
import { readStoredProfile } from "./human-profile-store";
import { crossChannelReplyOrigin } from "./product-cross-channel-reply";
import { messageMutationActor } from "./agent-run-channel-delegation";
import { cardAnswer, questionnaireAnswerTarget, settledQuestionnaireRefusal } from "./questionnaire-answer";
import { answerQuestionnaireCard } from "./questionnaire-answer-inbox";
import { containsRawSayMarker } from "./raw-say-marker";
import { channelBlockSessionStub } from "./channel-block-session-sync";
import { normalizeDocumentRecoveryOpIds } from "@xmatrix/db";
import { postgresListSettledDocumentOpIds, postgresReadCollaborativeChannelBlock } from "./postgres-message-authority";
import {
  requireAuth,
  readBoundedRequestBody,
  requireAgentRunPermission,
  actorUserId,
  productCommandId,
  channelAppMentionsForPublicMessage,
  jsonErrors,
  requestErrorResponse,
} from "./index-shared";
import {
  appendChannelMessage,
  channelMessageCommand,
  channelMessageMove,
  channelMessageMoves,
  channelMessageResponse,
  channelMessageResult,
  inferAgentRunWorkBlockId,
  scheduleChannelLiveDelivery,
  committedEditCursorSpan,
  committedEditPostCommit,
  committedLiveRouting,
  committedWorkTarget,
} from "./channel-messages";
import { registerChannelInlineCommentRoutes } from "./index-routes-channel-inline-comments";
import { registerChannelSubscriptionRoutes } from "./index-routes-channel-subscriptions";

type MessageRouteContext = Context<{ Bindings: Env }, "/api/channels/:channelId/messages/:messageId/*">;

/**
 * The authenticated actor mutating one message.
 */
async function messageMutationContext(c: MessageRouteContext) {
  const channelId = c.req.param("channelId");
  const messageId = c.req.param("messageId");
  const authUser = await requireAuth(c.req.raw, c.env);
  const actor = await messageMutationActor(c.env, authUser, channelId);
  if (actor instanceof Response) return actor;
  return { ...actor, authUser, channelId, messageId };
}

function mutationMessageResponse(c: MessageRouteContext,
  mutation: Exclude<Awaited<ReturnType<typeof messageMutationContext>>, Response>,
  receipt: Record<string, unknown>, content: Record<string, unknown>): Response {
  const { messageId, channelId, from } = mutation;
  return c.json({ ok: true, message: { messageId, channelId, sequence: receipt.sequence, from, ...content } });
}

function parsePlacementAnchorId(value: unknown): string | undefined | null {
  if (value === undefined) return undefined;
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= 300
    ? value.trim()
    : null;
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

function moveActorSnapshot(
  mutation: Exclude<Awaited<ReturnType<typeof messageMutationContext>>, Response>,
): Record<string, unknown> {
  return {
    ...mutation.from,
    ...(mutation.run?.instanceId ? { instanceId: mutation.run.instanceId } : {}),
  };
}

async function answerCard(c: Context<{ Bindings: Env }>, auth: AuthUser, channelId: string,
  target: ReturnType<typeof cardAnswer>): Promise<Response> {
  if (!target) return c.json({ error: "Invalid questionnaire answer" }, 400);
  if (auth.agentRun) return c.json({ error: "A person answers their own questionnaire" }, 403);
  const answered = await answerQuestionnaireCard(c.env, {
    channelId, messageId: target.cardMessageId, answers: target.answers, participant: { kind: "user", id: auth.id },
  });
  if (!answered) return c.json({ error: "No such questionnaire card" }, 404);
  if (!answered.changed) return c.json(settledQuestionnaireRefusal(answered.state), 409);
  return c.json({ ok: true, cardMessageId: target.cardMessageId, questionnaireState: answered.state });
}

/** Channel message append, attachment, reaction, edit and delete routes. */
export function registerChannelMessageRoutes(app: Hono<{ Bindings: Env }>): void {
  app.post("/api/channels/:channelId/blocks/:blockId/answer", c => jsonErrors(c, async () => {
    const auth = await requireAuth(c.req.raw, c.env);
    const bytes = await readBoundedRequestBody(c.req.raw, 64 * 1024);
    const body = bytes && plainRecord(await new Response(bytes).json().catch(() => null));
    if (!body || Object.keys(body).some(key => key !== "answers")) return c.json({ error: "Expected only answers" }, 400);
    return answerCard(c, auth, c.req.param("channelId"), cardAnswer(c.req.param("blockId"), body.answers));
  }));

  // Both wire versions use one append authority. Normalize before computing
  // the journal fingerprint so a stored pre-upgrade retry has the same ID.
  const append = async (
    c: Context<{ Bindings: Env }, "/api/channels/:channelId/messages" | "/api/channels/:channelId/document/append">,
    document: boolean,
  ) => {
    let authUser: AuthUser;
    try {
      authUser = await requireAuth(c.req.raw, c.env);
    } catch (error) {
      return requestErrorResponse(c, error);
    }

    try {
      const channelId = c.req.param("channelId");
      let rawBody = await c.req.json().catch(() => ({}));
      if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
        return c.json({ error: "Message request must be a JSON object" }, 400);
      }
      if (document) {
        const { opId, insertText, afterBlockId, underBlockId, replyToBlockId, ...options } = rawBody;
        if (typeof opId !== "string" || !opId.trim() || typeof insertText !== "string" ||
            ["clientMessageId", "body", "afterMessageId", "underMessageId", "replyToMessageId"].some(k => k in options)) {
          return c.json({ error: "Expected a document append with opId and insertText", code: "invalid_request" }, 400);
        }
        rawBody = {
          ...options, clientMessageId: opId, body: insertText,
          ...(afterBlockId !== undefined ? { afterMessageId: afterBlockId } : {}),
          ...(underBlockId !== undefined ? { underMessageId: underBlockId } : {}),
          ...(replyToBlockId !== undefined ? { replyToMessageId: replyToBlockId } : {}),
        };
      }
      const allowedMessageFields = new Set([
        "afterMessageId",
        "awaitsResponse",
        "invocationSelections",
        "finalReplyExecutionId",
        "appMentions",
        "launch",
        "attachments",
        "body",
        "clientMessageId",
        "fold",
        "voiceHandoff",
        "metadata",
        "readThroughSequence",
        "replyToMessageId",
        "senderAgentId",
        "senderAgentInstanceId",
        "senderAgentName",
        "senderExecutionKey",
        "senderRunId",
        "summonIntents",
        "underMessageId",
      ]);
      const unexpectedMessageFields = Object.keys(rawBody).filter(
        (field) => !allowedMessageFields.has(field),
      );
      if (unexpectedMessageFields.length > 0) {
        return c.json(
          { error: `Message request contains unexpected fields: ${unexpectedMessageFields.join(", ")}` },
          400,
        );
      }
      const body = rawBody as {
        afterMessageId?: unknown;
        underMessageId?: unknown;
        awaitsResponse?: unknown;
        readThroughSequence?: unknown;
        invocationSelections?: unknown;
        finalReplyExecutionId?: string;
        body?: string;
        clientMessageId?: string;
        voiceHandoff?: unknown;
        replyToMessageId?: string;
        appMentions?: ChannelAppMention[];
        metadata?: Record<string, unknown>;
        fold?: unknown;
        attachments?: unknown;
        senderAgentId?: string;
        senderAgentName?: string;
        senderAgentInstanceId?: string;
        senderRunId?: string;
        senderExecutionKey?: string;
        launch?: unknown;
        summonIntents?: unknown;
      };
      // A typed handoff cannot be combined with ordinary post or attribution features.
      const voice = body.voiceHandoff === undefined ? undefined : voiceRequest(rawBody);
      if (body.voiceHandoff !== undefined && (!voice || authUser.agentRun || authUser.mcpApplication)) {
        return c.json({ error: "Invalid voice handoff" }, 400);
      }
      // Older Web clients use the send endpoint. Decode before any prose,
      // mentions, placement or launch handling, including malformed answers.
      if (isQuestionnaireAnswerMetadata(body.metadata)) {
        return await answerCard(c, authUser, channelId, questionnaireAnswerTarget(body.metadata));
      }
      const message = channelAppMentionsForPublicMessage(body.body, body.appMentions);
      const principal = authUser.agentRun;
      if (body.invocationSelections !== undefined) {
        if (principal || body.senderAgentId || body.senderAgentInstanceId) return c.json({
          error: "Agent invocation selections require a Human caller", code: "invocation_selection_forbidden",
        }, 403);
      }
      if (body.launch !== undefined && typeof body.launch !== "boolean") {
        return c.json({ error: "launch must be a boolean" }, 400);
      }
      // The web composer asks every send to start the Agents it mentions. One
      // from before `launch` sent Jev's draft readings instead, only with a summon.
      const launch = body.launch === true || body.summonIntents !== undefined;
      // A bare Agent name cannot identify a live Instance. Refuse before any
      // publication rather than report success for a message that cannot route;
      // No text in the body (such as the retired `launch:force`) replaces an explicit launch request.
      const transcript = !principal && !body.senderAgentId && body.launch === false && !launch &&
        voiceBlockOf(body.metadata) && isVoiceTranscriptBlock({ body: message.body });
      const unaddressed = transcript || launch || typeof body.body !== "string" ? [] : summonMentions(body.body);
      if (unaddressed.length) {
        const readPrincipal = principal
          ? { kind: "agent" as const, id: principal.agentId, agentSpaceId: principal.spaceId }
          : { kind: "user" as const, id: authUser.id };
        const channel = await getChannel(c.env, { channelId, principal: readPrincipal, purpose: "send-refusal" })
          .then((result) => result.channel as { instanceRecords?: InstanceRecord[] })
          .catch(() => null);
        const peers = channelPeerInstances(channel?.instanceRecords, principal?.instanceId ?? undefined);
        return c.json({
          error: agentInstanceRequiredMessage(unaddressed, peers),
          code: "agent_instance_required",
        }, 400);
      }
      if (body.awaitsResponse !== undefined && typeof body.awaitsResponse !== "boolean") {
        return c.json({ error: "awaitsResponse must be a boolean" }, 400);
      }
      const placement = parsePlacementAnchors(body, false);
      if (!placement.ok) return c.json({ error: placement.error }, 400);
      const { afterMessageId, underMessageId } = placement;
      if (!readThroughSequenceValid(body.readThroughSequence)) {
        return c.json({ error: "readThroughSequence must be a non-negative safe integer" }, 400);
      }
      if (body.finalReplyExecutionId !== undefined) {
        if (!principal) return c.json({ error: "Final reply requires an authenticated Agent Run" }, 403);
        if (typeof body.finalReplyExecutionId !== "string" ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u.test(body.finalReplyExecutionId)) {
          return c.json({ error: "Final reply requires a canonical execution UUID" }, 400);
        }
      }
      // Throws unless this Run holds the attachment-write permission. Under the
      // PostgreSQL authority the append itself proves the exact Run and its
      // write access to this Channel, exactly as for a text send, so a Run may
      // attach files wherever it may write; elsewhere it stays birth-pinned.
      if (body.attachments !== undefined && principal) {
        await requireAgentRunPermission(
          c.env,
          authUser,
          AGENT_RUN_PERMISSION_CHANNEL_ATTACHMENTS_WRITE,
          undefined,
        );
      }
      if (!runAttributionIdentityMatches({
        hasPrincipal: Boolean(principal),
        agentMatch: !body.senderAgentId || body.senderAgentId === principal?.agentId,
        runMatch: !body.senderRunId || body.senderRunId === principal?.runId,
        execKeyMatch: !body.senderExecutionKey || body.senderExecutionKey === principal?.executionKey,
        instanceMatch: !principal?.instanceId || !body.senderAgentInstanceId || body.senderAgentInstanceId === principal.instanceId,
      })) {
        return c.json({ error: "Sender identity does not match the Agent run token" }, 403);
      }
        const voiceMetadata = voice && !message.appMentions?.length
          ? await authorizeVoiceHandoff(c.env, channelId, authUser.id, voice) : undefined;
        if (voice && !voiceMetadata) return c.json({ error: "Voice handoff unavailable for this call or view" }, 403);
        const voiceReply = principal && body.finalReplyExecutionId && typeof message.body === "string"
          ? await resolveVoiceFinal(c.env, channelId, { kind: "agent", id: principal.agentId, agentSpaceId: principal.spaceId },
            message.body, body.finalReplyExecutionId) : undefined;
        if (voiceReply) message.body = voiceReply.goodbye;
        const messageId = body.clientMessageId?.trim() || crypto.randomUUID();
        // Room allowed a human owner to attribute a post to a live Agent Run when
        // the host session is gone (daemon run-scoped birth-channel send).
        let attributedAgent: {
          agentId: string;
          agentName: string;
          runId: string;
          executionKey: string;
          /** The live Run's Instance. An Agent message is never committed without it. */
          instanceId: string;
        } | undefined;
        if (
          !principal &&
          typeof body.senderAgentId === "string" && body.senderAgentId.trim() &&
          typeof body.senderRunId === "string" && body.senderRunId.trim() &&
          typeof body.senderExecutionKey === "string" && body.senderExecutionKey.trim()
        ) {
          // Room fail-closed: do not distinguish missing vs mismatched run credentials.
          const runResult = await runtimeRepository(c.env).getRun({ requestId: crypto.randomUUID(),
            runId: body.senderRunId.trim(), actorUserId: authUser.id }).catch(() => undefined);
          if (!runResult) {
            return c.json({ error: "Sender identity does not match a live Agent run" }, 403);
          }
          const run = runResult.run as Record<string, unknown>;
          if (!liveRunIsAdmitted(
            snapshotLiveRunFromProductGateway(run),
            {
              agentId: body.senderAgentId.trim(),
              channelId,
              executionKey: body.senderExecutionKey.trim(),
            },
            LIVE_RUN_LAUNCH_FIELDS,
          )) {
            return c.json({ error: "Sender identity does not match a live Agent run" }, 403);
          }
          /* An Agent message names its exact live Instance or it is not
             committed. Two live Instances of one Agent are separate
             participants, and a reader asking "did I write this?" — the
             delivery path's own-echo filter above all — can only answer for
             the whole Agent when the Instance is missing, which makes those
             two Instances deaf to each other. The Run was just admitted as
             live, so its Instance is the authoritative answer here; the
             signed-principal path enforces the same rule below. */
          const attributedInstanceId = typeof run.instanceId === "string"
            ? run.instanceId.trim()
            : "";
          if (!attributedInstanceId) {
            return c.json(
              { error: "Agent message requires its exact live Instance identity" },
              403,
            );
          }
          if (typeof body.senderAgentInstanceId === "string" &&
              body.senderAgentInstanceId.trim() &&
              body.senderAgentInstanceId.trim() !== attributedInstanceId) {
            return c.json({ error: "Sender identity does not match a live Agent run" }, 403);
          }
          // A Run's actor is its Instance; PostgreSQL prepareAppend loads its
          // registration identity with the append.
          const runMetadata = run.metadata && typeof run.metadata === "object" && !Array.isArray(run.metadata)
            ? run.metadata as Record<string, unknown> : {};
          attributedAgent = {
            instanceId: attributedInstanceId,
            agentId: attributedInstanceId,
            agentName: typeof body.senderAgentName === "string" && body.senderAgentName.trim()
              ? body.senderAgentName.trim()
              : typeof runMetadata.agentName === "string" && runMetadata.agentName.trim()
                ? runMetadata.agentName.trim() : attributedInstanceId,
            runId: body.senderRunId.trim(),
            executionKey: body.senderExecutionKey.trim(),
          };
        }
        const appendPrincipal = principal
          ? { kind: "agent" as const, id: principal.agentId }
          : attributedAgent
            ? { kind: "agent" as const, id: attributedAgent.agentId }
            : { kind: "user" as const, id: authUser.id };
        const agentInstanceId = principal
          ? principal.instanceId || body.senderAgentInstanceId?.trim()
          : undefined;
        if (principal && !agentInstanceId) {
          return c.json(
            { error: "Agent message requires its exact live Instance identity" },
            403,
          );
        }
        if ((principal || attributedAgent) && containsRawSayMarker(message.body)) {
          return c.json(
            {
              error: "Refusing raw ⟦say⟧ reply markers in message body: write ⟦say⟧ … ⟦/say⟧ directly in your output instead of passing markers to a send command.",
              code: "raw_say_marker_in_message_body",
            },
            400,
          );
        }
        /* The signed Run principal fixes immutable identity; PostgreSQL
           prepareAppend validates the current Run/Instance and loads both the
           exact Profile identity and that Instance's presentation in the same
           transaction as authorization and the observed head — so the row,
           not this read, is now the header's source, and it wins key by key.
           This read stays as the gap-filler until the row is observed carrying
           presentation in production. Dropping a presentation read because a
           new source *should* cover it is precisely how every header committed
           bare for two weeks; the binding push-down already made it cheap. */
        const liveAgentSessions = principal
          ? (await Promise.all(relayRuntimeCellsForOwners(c.env, [principal.ownerUserId]).map((cell) =>
              loadLiveAgentPresenceFromRuntime(cell, c.req.url, {
                agentId: principal.agentId,
                runId: principal.runId,
                instanceId: agentInstanceId!,
                channelId,
              })))).flat()
          : [];
        const liveMessagePresentation = principal
          ? agentMessagePresentationForLiveBinding(liveAgentSessions, {
              agentId: principal.agentId,
              runId: principal.runId,
              instanceId: agentInstanceId!,
              channelId,
            })
          : undefined;
        const trustedAgentSenderPresentation = principal
          ? liveMessagePresentation ?? {
              identityId: principal.agentId, kind: "agent", agentId: principal.agentId,
              label: principal.agentName, name: principal.agentName, agentName: principal.agentName,
              email: "",
              userId: principal.ownerUserId, instanceId: agentInstanceId!,
            }
          : undefined;
        // Keys only the Hub writes (provenance, activity, relayed-reply origin)
        // never come from the caller: a sender could otherwise pass a message
        // off as a system notice that no Agent is woken by.
        const normalizedAppendFold = body.fold === undefined || body.fold === null
          ? undefined
          : normalizeBlockFold(body.fold, message.body);
        if (body.fold !== undefined && body.fold !== null && !normalizedAppendFold) {
          return c.json({ error: "fold must specify defaultCollapsed: true and a non-empty summary" }, 400);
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
        // A retained CLI JWT can still carry the name from before onboarding.
        // Keep its authenticated identity/email fallback for historical accounts.
        const senderProfile = !principal && !attributedAgent
          ? await readStoredProfile(c.env, authUser.id) : null;
        const senderName = senderProfile?.name || authUser.name || authUser.email || authUser.id;
        const appendCommand = {
          commandId: productCommandId(c.req.raw, "append-message", messageId),
          messageId,
          channelId,
          body: message.body,
          ...(afterMessageId ? { afterMessageId } : {}),
          ...(underMessageId ? { underMessageId } : {}),
          ...(body.invocationSelections === undefined ? {} : { invocationSelections: body.invocationSelections }),
          ...(voiceReply ? { finalReplyVoiceAction: voiceReply.voiceAction } : {}),
          ...(body.finalReplyExecutionId === undefined ? {} : { finalReplyExecutionId: body.finalReplyExecutionId }),
          ...(body.awaitsResponse === true ? { awaitsResponse: true } : {}),
          ...(launch ? { launch: true } : {}),
          ...(body.readThroughSequence === undefined
            ? {} : { readThroughSequence: body.readThroughSequence as number }),
          principal: appendPrincipal,
          senderSnapshot: principal
            ? trustedAgentSenderPresentation
            : attributedAgent
              ? {
                  identityId: attributedAgent.agentId,
                  kind: "agent",
                  agentId: attributedAgent.agentId,
                  label: attributedAgent.agentName,
                  name: attributedAgent.agentName,
                  agentName: attributedAgent.agentName,
                  userId: authUser.id,
                  email: authUser.email,
                  instanceId: attributedAgent.instanceId,
                }
              : {
                  identityId: `user:${authUser.id}`,
                  kind: "user",
                  userId: authUser.id,
                  label: senderName,
                  name: senderName,
                  email: authUser.email,
                  avatarUrl: senderProfile ? senderProfile.image ?? undefined : authUser.avatarUrl,
                },
          ...(principal ? {
            agentRunProof: {
              runId: principal.runId,
              executionKey: principal.executionKey,
              instanceId: agentInstanceId!,
            },
          } : {}),
          ...(Object.keys(residual).length > 0 ? { residual } : {}),
          /* Every sender binds its attachments in the append itself. Binding an
             Agent's afterwards left the frame pushed at commit attachment-free,
             so an image an Agent sent never reached a Human client live. */
          ...(body.attachments === undefined ? {} : { attachments: body.attachments }),
        };
        const rawAgentSubmission = principal && agentInstanceId
          ? agentSendSubmissionCanonical({ channelId, messageId, agentId: principal.agentId,
              runId: principal.runId, instanceId: agentInstanceId }, rawBody)
          : null;
        const agentSendEvidence = rawAgentSubmission === null ? undefined : {
          agentSendFingerprint: await sha256Hex(rawAgentSubmission),
        };
        const result = await channelMessageResult(() =>
          appendChannelMessage(c.env, channelId, appendCommand, agentSendEvidence));
        if (!result.ok) return result.response;
        const committed = result.payload;
        const committedSenderSnapshot = committed.senderSnapshot &&
            typeof committed.senderSnapshot === "object" &&
            !Array.isArray(committed.senderSnapshot)
          ? committed.senderSnapshot as Record<string, unknown>
          : undefined;
        const committedSender = committedSenderSnapshot
          ? productMessageSenderPresentation(
              committedSenderSnapshot,
              appendPrincipal.kind,
              appendPrincipal.id,
            )
          : undefined;
        const committedAttachments = Array.isArray(committed.attachments)
          ? committed.attachments as ChannelAttachment[]
          : undefined;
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
        // A repeated handoff repairs its idempotent launch below, never delivers another steer.
        if (!voice || committed.reused !== true) scheduleChannelLiveDelivery(
          c.env,
          (task) => c.executionCtx.waitUntil(task),
          channelId,
          {
            channelId,
            messageId,
            sequence: Number(committed.sequence),
            ...committedPlacement,
            ...messagePublicationEvidence(committed),
            body: message.body ?? "",
            from: committedSender || sender,
            sentAt: committed.committedAt,
            clientMessageId: messageId,
            ...(body.replyToMessageId ? { replyToMessageId: body.replyToMessageId } : {}),
            ...(Object.keys(appMetadata).length > 0 ? { metadata: appMetadata } : {}),
            ...(committedAttachments?.length ? { attachments: committedAttachments } : {}),
          },
          committedLiveRouting(committed),
        );
        let commandRefusals: string[] = [];
        if (!transcript && typeof message.body === "string") {
          // The message payload's sentAt predates validation and the database
          // transaction. Launch latency starts after the durable append returns,
          // so do not mislabel request-start time as commit time.
          const postCommitAt = new Date().toISOString();
          const postCommit = dispatchProductMessagePostCommit({
            env: c.env,
            channelId,
            messageId,
            body: message.body,
            actorUserId: actorUserId(authUser),
            senderKind: appendPrincipal.kind,
            senderId: appendPrincipal.id,
            ...(agentInstanceId || attributedAgent?.instanceId
              ? { senderInstanceId: agentInstanceId || attributedAgent?.instanceId } : {}),
            committedAt: postCommitAt,
            scheduleBackground: (task) => { try { c.executionCtx.waitUntil(task); } catch { /* no ExecutionContext outside Workers */ } },
            ...((principal?.runId || attributedAgent?.runId)
              ? { senderRunId: principal?.runId || attributedAgent?.runId } : {}),
            sequence: Number(committed.sequence),
            ...(body.launch === false || voice ? { skipFirstMessageAutoStart: true } : {}),
            ...(voice ? { voiceHandoff: true } : {}),
            ...(committed.reused !== true && body.invocationSelections === undefined
              ? { hasInvocationSelections: false } : {}),
            ...(committedAttachments?.length ? { attachments: committedAttachments } : {}),
            ...(crossChannelReplyOrigin(committed.replyOrigin)
              ? { replyOrigin: crossChannelReplyOrigin(committed.replyOrigin) } : {}),
            ...(committedWorkTarget(committed)
              ? { workTarget: committedWorkTarget(committed) } : {}),
            ...(body.finalReplyExecutionId ? { isFinalReply: true } : {}),
          });
          // waitUntil is cancelled after the response and the summon then vanishes.
          if (voice || productMessageControlFinishesBeforeResponse(message.body)) {
            // The message is committed; a handover the coordinator refused is a
            // retryable 503, and its retry re-runs the same launch idempotently.
            // A command that did nothing answers its sender here, not only on the message.
            commandRefusals = (await postCommit).refusals;
          } else c.executionCtx.waitUntil(postCommit.catch(() => undefined));
        }
        if (authUser.agentRun) {
          const writtenLen = (message.body ?? "").length;
          recordChannelBlockAttention(c, authUser.agentRun, channelId, messageId, "writing", {
            charOffset: writtenLen,
            charEnd: writtenLen,
          });
        }
        return c.json({
          ...(document ? {
            ok: true, opId: body.clientMessageId, blockId: messageId,
            newRevision: committed.contentRevision, reused: committed.reused === true,
            updatedBlocks: [{ blockId: messageId, body: message.body ?? "", entityVersion: committed.entityVersion ?? 1,
              sequence: committed.sequence, ...committedPlacement }],
          } : {}),
          message: {
            messageId,
            channelId,
            sequence: committed.sequence,
            ...committedPlacement,
            ...messagePublicationEvidence(committed),
            changeSeq: committed.changeSeq,
            clientMessageId: body.clientMessageId?.trim() || undefined,
            from: committedSender || {
              ...sender,
              ...(senderAgentName ? { agentName: senderAgentName } : {}),
              ...(!senderAgentId && authUser.avatarUrl ? { avatarUrl: authUser.avatarUrl } : {}),
            },
            body: message.body ?? "",
            sentAt: committed.committedAt,
            replyToMessageId: body.replyToMessageId,
            appMentions: message.appMentions,
            metadata: voiceMetadata ?? body.metadata,
            ...(committedAttachments?.length ? { attachments: committedAttachments } : {}),
          },
          ...(commandRefusals.length ? { commandRefusals } : {}),
        });
    } catch (error) {
      return requestErrorResponse(c, error);
    }
  };
  app.post("/api/channels/:channelId/messages", c => append(c, false));
  app.post("/api/channels/:channelId/document/append", c => append(c, true));
  app.post("/api/channels/:channelId/messages/:messageId/attachments", async (c) => {
    try {
      const authUser = await requireAuth(c.req.raw, c.env);
      const channelId = c.req.param("channelId");
      const messageId = c.req.param("messageId");
      // A Run attaches files wherever it may write, as for a send.
      const runPrincipal = authUser.agentRun
        ? await requireAgentRunPermission(
            c.env,
            authUser,
            AGENT_RUN_PERMISSION_CHANNEL_ATTACHMENTS_WRITE,
          )
        : undefined;
      if (runPrincipal && channelId !== runPrincipal.channelId) {
        await requireAgentRunChannelDelegation(c.env, runPrincipal, [channelId]);
      }
      const body = (await c.req.json().catch(() => ({}))) as {
        attachments?: unknown;
      };
      const command = {
          commandId: productCommandId(
            c.req.raw,
            "message-attachment",
            `${messageId}:${runPrincipal?.agentId || authUser.id}`,
          ),
          channelId,
          messageId,
          attachments: body.attachments,
          actorUserId: actorUserId(authUser),
          principal: runPrincipal
            ? {
                kind: "agent",
                id: runPrincipal.agentId,
                writeProof: {
                  runId: runPrincipal.runId,
                  instanceId: runPrincipal.instanceId ?? "",
                  executionKey: runPrincipal.executionKey,
                },
              }
            : { kind: "user", id: authUser.id },
        };
      return channelMessageResponse(() => channelMessageCommand(c.env, channelId, "message-attachment", command));
    } catch (error) {
      return requestErrorResponse(c, error);
    }
  });
  app.post("/api/channels/:channelId/messages/:messageId/reactions", (c) => jsonErrors(c, async () => {
    const mutation = await messageMutationContext(c);
    if (mutation instanceof Response) return mutation;
    const { authUser, channelId, messageId, run, principal } = mutation;
    const body = (await c.req.json().catch(() => ({}))) as { emoji?: string };
    const command = {
      commandId: productCommandId(c.req.raw, "message-reaction", `${messageId}:${principal.id}:${body.emoji || ""}`),
      channelId, messageId, emoji: body.emoji,
      reactorLabel: run ? run.agentName : authUser.name || authUser.email,
      ...(run ? {} : { actorUserId: authUser.id }), principal,
    };
    return channelMessageResponse(() => channelMessageCommand(c.env, channelId, "message-reaction", command));
  }));
  /* An Agent subscribes its conversation to a pull request
     (docs/design/conversation-activity.md §3.6) or to a workflow run it
     started, instead of polling GitHub; it is answered once that is decided. */
  for (const subscription of [
    { path: "pull-requests", subject: "a pull request", command: "pull-request-subscribe",
      subscribe: subscribeRunToPullRequest, invalid: (error: unknown) => error instanceof ChannelActivityInvalid
        ? { error: "A pull request is named by its https://github.com/<owner>/<repo>/pull/<n> URL",
          code: "invalid_pull_request_url" } : undefined },
    { path: "workflow-runs", subject: "a workflow run", command: "workflow-run-subscribe",
      subscribe: subscribeRunToWorkflowRun, invalid: (error: unknown) => error instanceof WorkflowRunUrlInvalid
        ? { error: error.message, code: "invalid_workflow_run_url" } : undefined },
  ]) {
    app.post(`/api/channels/:channelId/${subscription.path}`, (c) => jsonErrors(c, async () => {
      const authUser = await requireAuth(c.req.raw, c.env);
      const channelId = c.req.param("channelId");
      const actor = await messageMutationActor(c.env, authUser, channelId);
      if (actor instanceof Response) return actor;
      const run = actor.run;
      if (!run) {
        return c.json({ error: `Subscribing to ${subscription.subject} requires an Agent Run`,
          code: "agent_run_required" }, 403);
      }
      const body = (await c.req.json().catch(() => ({}))) as {
        url?: unknown;
        underMessageId?: unknown;
        afterMessageId?: unknown;
        anchorMessageId?: unknown;
      };
      const placement = parsePlacementAnchors(
        {
          afterMessageId: body.afterMessageId,
          underMessageId: body.underMessageId ?? body.anchorMessageId,
        },
        false,
      );
      if (!placement.ok) return c.json({ error: placement.error, code: "invalid_placement_anchor" }, 400);
      const effectiveUnderMessageId = placement.underMessageId === undefined && placement.afterMessageId === undefined && run.instanceId
        ? await inferAgentRunWorkBlockId(c.env, {
            channelId,
            instanceId: run.instanceId,
            principal: { kind: "agent", id: run.agentId, agentSpaceId: run.spaceId },
          })
        : placement.underMessageId;
      try {
        return c.json({ ok: true, ...await subscription.subscribe(c.env, {
          spaceId: run.spaceId, channelId, ownerUserId: run.ownerUserId, url: body.url,
          subscriberInstanceId: run.instanceId,
          commandId: productCommandId(c.req.raw, subscription.command),
          ...(effectiveUnderMessageId !== undefined ? { underMessageId: effectiveUnderMessageId } : {}),
          ...(placement.afterMessageId !== undefined ? { afterMessageId: placement.afterMessageId } : {}),
        }) });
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
    if (!channelId) return c.json({ error: "channelId is required", code: "invalid_channel_id" }, 400);
    const actor = await messageMutationActor(c.env, authUser, channelId);
    if (actor instanceof Response) return actor;
    const body = (await c.req.json().catch(() => ({}))) as {
      enabled?: unknown;
      source?: unknown;
    };
    const enabled = forcedEnabled !== undefined
      ? forcedEnabled
      : body.enabled === undefined
        ? true
        : body.enabled;
    if (typeof enabled !== "boolean") {
      return c.json({ error: "enabled must be a boolean", code: "invalid_space_flow_subscription" }, 400);
    }
    const rawSource = typeof body.source === "string" ? body.source.trim().toLowerCase() : "";
    const source = rawSource === "" ? SPACE_CONNECTOR.events!.singleSource! : rawSource;
    if (source !== "flows" && source !== "pages") {
      return c.json({ error: "source must be flows or pages", code: "invalid_space_flow_subscription" }, 400);
    }
    const ownerUserId = actor.run ? actor.run.ownerUserId : authUser.id;
    // Older clients submit a boolean. The connector owns both operations.
    const action = enabled ? "subscribe" : "unsubscribe";
    const input = { env: c.env, channelId, actorUserId: ownerUserId,
      messageId: productCommandId(c.req.raw, `space-${source}-${action}`),
      body: `@${SPACE_CONNECTOR.id}:${action}:${source}` };
    const statement = parseConnectorSubscription(SPACE_CONNECTOR, input.body);
    if (!statement?.ok) throw new Error("Invalid built-in subscription");
    const scope = await commandScope(SPACE_CONNECTOR, input);
    if (typeof scope === "string" || (actor.run && actor.run.spaceId !== scope.spaceId)) {
      return c.json({ error: "Channel not found", code: "channel_not_found" }, 404);
    }
    const result = await applyConnectorSubscription(SPACE_CONNECTOR, input, scope, statement, "", SPACE_SUBSCRIPTIONS);
    if (result.status !== "completed") return c.json({ error: result.summary }, 400);
    return c.json({ ok: true, enabled, subscription: enabled ? "subscribed" : "unsubscribed",
      wokenInstanceIds: result.wokenInstanceIds ?? [] });
  };
  app.post("/api/channels/:channelId/space-flows", (c) => jsonErrors(c, () => handleSpaceFlowSubscription(c)));
  app.delete("/api/channels/:channelId/space-flows", (c) => jsonErrors(c, () => handleSpaceFlowSubscription(c, false)));
  registerChannelSubscriptionRoutes(app);
  app.patch("/api/channels/:channelId/messages/:messageId", (c) => jsonErrors(c, async () => {
    const mutation = await messageMutationContext(c);
    if (mutation instanceof Response) return mutation;
    const { channelId, messageId, principal } = mutation;
    const body = (await c.req.json().catch(() => ({}))) as {
      body?: string;
      baseBody?: unknown;
      voiceTranscript?: unknown;
      fold?: unknown;
      expectedEntityVersion?: unknown;
      sourceExecutionId?: string;
      invocationSelections?: unknown;
      recoveryOpIds?: unknown;
    };
    if (body.fold !== undefined && body.fold !== null && (typeof body.fold !== "object" || Array.isArray(body.fold))) {
      return c.json({ error: "fold must be an object or null" }, 400);
    }
    const expectedEntityVersion =
      typeof body.expectedEntityVersion === "number"
      && Number.isInteger(body.expectedEntityVersion)
      && body.expectedEntityVersion >= 1
        ? body.expectedEntityVersion
        : undefined;
    if (body.expectedEntityVersion !== undefined && expectedEntityVersion === undefined) {
      return c.json({ error: "expectedEntityVersion must be a positive integer" }, 400);
    }
    let recoveryOpIds: readonly string[] = [];
    if (body.recoveryOpIds !== undefined) {
      try {
        recoveryOpIds = normalizeDocumentRecoveryOpIds(body.recoveryOpIds);
      } catch (error) {
        const message = error instanceof Error ? error.message : "recoveryOpIds is invalid";
        return c.json({ error: message }, 400);
      }
    }
    if (body.voiceTranscript !== undefined && (
      principal.kind !== "user" || typeof body.voiceTranscript !== "string" || body.body !== undefined ||
      body.invocationSelections !== undefined || expectedEntityVersion === undefined
    )) {
      return c.json({ error: "Invalid voice transcript checkpoint" }, 400);
    }
    if (principal.kind === "agent" && containsRawSayMarker(body.body)) {
      return c.json(
        {
          error: "Refusing raw ⟦say⟧ reply markers in message body: write ⟦say edit:<messageId>⟧ … ⟦/say⟧ directly in your output.",
          code: "raw_say_marker_in_message_body",
        },
        400,
      );
    }
    const sourceExecutionId = typeof body.sourceExecutionId === "string" && body.sourceExecutionId.trim()
      ? body.sourceExecutionId.trim().slice(0, 300)
      : undefined;
    const command = {
      commandId: productCommandId(c.req.raw, "edit-message"),
      messageId,
      channelId,
      ...(body.voiceTranscript !== undefined ? { voiceTranscript: body.voiceTranscript } : {}),
      ...(body.body !== undefined ? { body: body.body } : {}),
      ...(body.fold !== undefined ? { fold: body.fold } : {}),
      ...(typeof body.baseBody === "string" ? { baseBody: body.baseBody } : {}),
      ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}),
      actorSnapshot: moveActorSnapshot(mutation),
      ...(sourceExecutionId ? { sourceExecutionId } : {}),
      ...(principal.kind === "user" && body.invocationSelections !== undefined
        ? { invocationSelections: body.invocationSelections } : {}),
      ...(recoveryOpIds.length > 0 ? { recoveryOpIds } : {}),
      principal,
    };
    const result = await channelMessageResult(() => channelMessageCommand(c.env, channelId, "edit-message", command));
    if (!result.ok) return result.response;
    const editPostCommit = committedEditPostCommit(result.payload);
    if (editPostCommit) {
      await scheduleBestEffortPostCommit(c, dispatchProductMessageEditPostCommit({ env: c.env, ...editPostCommit }));
    }
    const committedBody = typeof result.payload.body === "string"
      ? result.payload.body
      : typeof body.body === "string"
        ? body.body.trim()
        : "";
    const editSpan = committedEditCursorSpan(result.payload)
      ?? { charOffset: committedBody.length, charEnd: committedBody.length };
    recordChannelBlockAttention(c, mutation.run, channelId, messageId, "editing", editSpan);
    return mutationMessageResponse(c, mutation, result.payload, {
      ...(result.payload.from ? { from: result.payload.from } : {}),
      ...(typeof result.payload.entityVersion === "number" ? { entityVersion: result.payload.entityVersion } : {}),
      ...(typeof result.payload.position === "string" ? { position: result.payload.position } : {}),
      ...(typeof result.payload.parentMessageId === "string" ? { parentMessageId: result.payload.parentMessageId } : {}),
      ...(result.payload.editedBy ? { editedBy: result.payload.editedBy } : {}),
      ...(Array.isArray(result.payload.attachments) ? { attachments: result.payload.attachments } : {}),
      ...(Array.isArray(result.payload.wokenInstanceIds)
        ? { wokenInstanceIds: result.payload.wokenInstanceIds } : {}),
      ...(Array.isArray(result.payload.settledRecoveryOpIds)
        ? { settledRecoveryOpIds: result.payload.settledRecoveryOpIds } : {}),
      body: committedBody,
      sentAt: typeof result.payload.sentAt === "string" ? result.payload.sentAt : result.payload.editedAt,
      editedAt: result.payload.editedAt,
    });
  }));
  app.get("/api/channels/:channelId/messages/:messageId/settled-ops", (c) => jsonErrors(c, async () => {
    const mutation = await messageMutationContext(c);
    if (mutation instanceof Response) return mutation;
    const { channelId, messageId, principal } = mutation;
    const rawParams = c.req.queries("opIds") ?? [];
    const expanded = rawParams
      .flatMap((chunk) => chunk.split(","))
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);
    let opIds: readonly string[];
    try {
      opIds = normalizeDocumentRecoveryOpIds(expanded);
    } catch (error) {
      const message = error instanceof Error ? error.message : "opIds is invalid";
      return c.json({ error: message }, 400);
    }
    const result = await channelMessageResult(() =>
      postgresListSettledDocumentOpIds(c.env, {
        channelId,
        blockId: messageId,
        principal,
        opIds,
      }),
    );
    if (!result.ok) return result.response;
    return c.json(result.payload, 200, { "cache-control": "private, no-store" });
  }));
  app.post("/api/channels/:channelId/blocks/:blockId/yjs", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    if (authUser.agentRun) {
      return c.json(
        { error: "Agents edit channel blocks through PATCH /messages/:messageId", code: "agent_yjs_forbidden" },
        403,
      );
    }
    const channelId = c.req.param("channelId");
    const blockId = c.req.param("blockId");
    const reqBody = (await c.req.json().catch(() => ({}))) as { document?: unknown };
    if (reqBody.document !== undefined && reqBody.document !== CHANNEL_BLOCK_YJS_FRAGMENT) {
      return c.json(
        { error: "This block editor is out of date; reload to keep editing", code: "channel_block_client_outdated" },
        409,
      );
    }
    const actor = await messageMutationActor(c.env, authUser, channelId);
    if (actor instanceof Response) return actor;
    const block = await channelMessageResult(async () => ({
      ...await postgresReadCollaborativeChannelBlock(c.env, {
        channelId,
        blockId,
        principal: actor.principal,
      }),
    }));
    if (!block.ok) return block.response;
    const canEdit = block.payload.canEdit === true;
    const entityVersion = Number(block.payload.entityVersion ?? 0);
    const stub = channelBlockSessionStub(c.env, channelId, blockId);
    if (!stub) {
      return c.json(
        { error: "Live block co-editing sessions are unavailable", code: "channel_block_session_unavailable" },
        503,
      );
    }
    const ticket = `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll("-", "");
    const label = authUser.name || authUser.email;
    const registered = await stub.fetch(
      new Request("https://page-session/internal/channel-block/ticket", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ticket,
          channelId,
          blockId,
          canEdit,
          head: {
            body: typeof block.payload.body === "string" ? block.payload.body : "",
            entityVersion,
            ...(block.payload.crdtState instanceof Uint8Array ? { document: base64UrlEncodeBytes(block.payload.crdtState) } : {}),
            ...(block.payload.hasAttachments === true ? { hasAttachments: true } : {}),
          },
          principal: {
            id: authUser.id,
            label,
            actorSnapshot: actor.from,
          },
        }),
      }),
    );
    if (!registered.ok) {
      return c.json(
        { error: "Block co-editing session is unavailable", code: "channel_block_session_unavailable" },
        503,
      );
    }
    const response: ChannelBlockYjsTicketResponse = {
      protocol: `${CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX}${ticket}`,
      socketPath: channelBlockYjsSocketPath(channelId, blockId),
      canEdit,
      entityVersion,
      fragment: CHANNEL_BLOCK_YJS_FRAGMENT,
      heartbeat: CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
    };
    return c.json(response, 200, { "cache-control": "no-store" });
  }));
  app.get("/ws/channels/:channelId/blocks/:blockId/yjs", async (c) => {
    const protocol = c.req.header("sec-websocket-protocol")?.split(",")[0]?.trim() ?? "";
    if (c.req.header("Upgrade") !== "websocket" || !protocol.startsWith(CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX)) {
      return c.json({ error: "Expected a channel block Yjs WebSocket" }, 426);
    }
    const stub = channelBlockSessionStub(c.env, c.req.param("channelId"), c.req.param("blockId"));
    if (!stub) {
      return c.json({ error: "Live block co-editing sessions are unavailable" }, 503);
    }
    const headers = new Headers(c.req.raw.headers);
    headers.set("x-xmatrix-channel-block-ticket", protocol.slice(CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX.length));
    return stub.fetch(new Request("https://page-session/ws-channel-block", { headers }));
  });
  const parseExpectedEntityVersion = (value: unknown): { ok: true; value?: number } | { ok: false; error: string } => {
    if (value === undefined || value === null || value === "") return { ok: true };
    if (typeof value === "number") {
      if (!Number.isSafeInteger(value) || value < 1) {
        return { ok: false, error: "expectedEntityVersion must be a positive integer" };
      }
      return { ok: true, value };
    }
    if (typeof value === "string" && /^[1-9][0-9]*$/u.test(value)) {
      const parsed = Number(value);
      if (Number.isSafeInteger(parsed) && parsed >= 1) return { ok: true, value: parsed };
    }
    return { ok: false, error: "expectedEntityVersion must be a positive integer" };
  };
  const executeMove = async (
    c: MessageRouteContext,
    mutation: Exclude<Awaited<ReturnType<typeof messageMutationContext>>, Response>,
    kind: "move-message" | "revert-message-move",
    extra?: { afterMessageId?: string; underMessageId?: string; expectedEntityVersion?: number },
  ) => {
    const { channelId, messageId, principal } = mutation;
    const result = await channelMessageResult(() =>
      channelMessageMove(c.env, channelId, kind, {
        commandId: productCommandId(c.req.raw, kind),
        channelId,
        messageId,
        principal,
        actorSnapshot: moveActorSnapshot(mutation),
        ...extra,
      }),
    );
    if (!result.ok) return result.response;
    recordChannelBlockAttention(c, mutation.run, channelId, messageId, "editing");
    return c.json({ ok: true, ...result.payload });
  };
  app.post("/api/channels/:channelId/messages/:messageId/move", (c) => jsonErrors(c, async () => {
    const mutation = await messageMutationContext(c);
    if (mutation instanceof Response) return mutation;
    const rawBody = await c.req.json().catch(() => ({}));
    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      return c.json({ error: "Move request must be a JSON object" }, 400);
    }
    const placement = parsePlacementAnchors(rawBody as { afterMessageId?: unknown; underMessageId?: unknown }, true);
    if (!placement.ok) return c.json({ error: placement.error }, 400);
    const expectedVersion = parseExpectedEntityVersion(
      (rawBody as { expectedEntityVersion?: unknown }).expectedEntityVersion ?? c.req.query("expectedEntityVersion"),
    );
    if (!expectedVersion.ok) return c.json({ error: expectedVersion.error }, 400);
    return executeMove(c, mutation, "move-message", {
      ...(placement.afterMessageId !== undefined ? { afterMessageId: placement.afterMessageId } : {}),
      ...(placement.underMessageId !== undefined ? { underMessageId: placement.underMessageId } : {}),
      ...(expectedVersion.value !== undefined ? { expectedEntityVersion: expectedVersion.value } : {}),
    });
  }));
  app.post("/api/channels/:channelId/messages/:messageId/move/revert", (c) => jsonErrors(c, async () => {
    const mutation = await messageMutationContext(c);
    if (mutation instanceof Response) return mutation;
    const rawBody = await c.req.json().catch(() => ({}));
    const bodyObj = rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)
      ? rawBody as { expectedEntityVersion?: unknown }
      : {};
    const expectedVersion = parseExpectedEntityVersion(
      bodyObj.expectedEntityVersion ?? c.req.query("expectedEntityVersion"),
    );
    if (!expectedVersion.ok) return c.json({ error: expectedVersion.error }, 400);
    return executeMove(
      c,
      mutation,
      "revert-message-move",
      expectedVersion.value !== undefined ? { expectedEntityVersion: expectedVersion.value } : undefined,
    );
  }));
  app.get("/api/channels/:channelId/messages/:messageId/moves", (c) => jsonErrors(c, async () => {
    const mutation = await messageMutationContext(c);
    if (mutation instanceof Response) return mutation;
    const { channelId, messageId, principal } = mutation;
    const limitParam = c.req.query("limit");
    const limit = limitParam !== undefined ? Number.parseInt(limitParam, 10) : undefined;
    const result = await channelMessageResult(() => channelMessageMoves(c.env, {
      channelId,
      messageId,
      principal,
      ...(limit !== undefined && Number.isSafeInteger(limit) && limit >= 1 ? { limit } : {}),
    }));
    if (!result.ok) return result.response;
    recordChannelBlockAttention(c, mutation.run, channelId, messageId, "reading");
    return c.json(result.payload, 200, { "cache-control": "private, no-store" });
  }));
  app.delete("/api/channels/:channelId/messages/:messageId", (c) => jsonErrors(c, async () => {
    const mutation = await messageMutationContext(c);
    if (mutation instanceof Response) return mutation;
    const { channelId, messageId, principal } = mutation;
    const permanent = c.req.query("permanent") === "true";
    const expectedVersionParam = c.req.query("expectedEntityVersion");
    let expectedEntityVersion: number | undefined;
    if (expectedVersionParam !== undefined && expectedVersionParam !== "") {
      if (!/^[1-9][0-9]*$/u.test(expectedVersionParam)) {
        return c.json({ error: "expectedEntityVersion must be a positive integer" }, 400);
      }
      const parsedVersion = Number(expectedVersionParam);
      if (!Number.isSafeInteger(parsedVersion) || parsedVersion < 1) {
        return c.json({ error: "expectedEntityVersion must be a positive integer" }, 400);
      }
      expectedEntityVersion = parsedVersion;
    }
    const commandKind = permanent ? "delete-message" : "recall-message";
    const command = {
        commandId: productCommandId(c.req.raw, commandKind),
        messageId,
        channelId,
        ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}),
        principal,
      };
    const result = await channelMessageResult(() => channelMessageCommand(c.env, channelId, commandKind, command));
    if (!result.ok) return result.response;
    if (principal.kind === "user") {
      const committedAt = typeof result.payload.committedAt === "string" ? result.payload.committedAt : undefined;
      await scheduleBestEffortPostCommit(
        c,
        dispatchProductMessageTombstonePostCommit({
          env: c.env,
          channelId,
          messageId,
          actorUserId: principal.id,
          ...(committedAt ? { committedAt } : {}),
        }),
      );
    }
    return mutationMessageResponse(c, mutation, result.payload, {
      body: "",
      sentAt: result.payload.committedAt,
      ...(permanent
        ? { deletedAt: result.payload.committedAt }
        : { recalledAt: result.payload.committedAt }),
    });
  }));
  registerChannelInlineCommentRoutes(app);
}
