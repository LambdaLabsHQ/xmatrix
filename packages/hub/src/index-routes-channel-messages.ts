import { base64UrlEncodeBytes } from "./relay-v2-primitives";
import { voiceRequest } from "./voice-handoff";
import { authorizeVoiceHandoff, resolveVoiceFinal } from "./voice-handoff-authority";
import { readThroughSequenceValid, runAttributionIdentityMatches } from "@xmatrix/core-mbt";
import * as mbt from "#mbt/http_routes_core";
import { shieldJson, unshieldValue } from "./mbt-json";
import type { Context, Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { runtimeRepository } from "./runtime-repository";
import {
  AGENT_RUN_PERMISSION_CHANNEL_ATTACHMENTS_WRITE, SPACE_CONNECTOR, agentSendSubmissionCanonical,
  BLOCK_FOLD_METADATA_KEY, voiceBlockOf, isVoiceTranscriptBlock, isQuestionnaireAnswerMetadata,
  plainRecord, callerMessageMetadata, CHANNEL_BLOCK_YJS_FRAGMENT, CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
  CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX, channelBlockYjsSocketPath, messagePublicationEvidence,
  normalizeBlockFold, sha256Hex, summonMentions, type ChannelBlockYjsTicketResponse, ChannelActivityInvalid,
} from "@xmatrix/protocol";
import type { ChannelAppMention, InstanceRecord } from "@xmatrix/protocol";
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
import { requireAgentRunChannelDelegation, messageMutationActor } from "./agent-run-channel-delegation";
import {
  dispatchProductMessageEditPostCommit, dispatchProductMessagePostCommit, dispatchProductMessageTombstonePostCommit,
  productMessageControlFinishesBeforeResponse, scheduleBestEffortPostCommit,
} from "./product-message-post-commit";
import { productMessageSenderPresentation } from "./message-sender-presentation";
import { readStoredProfile } from "./human-profile-store";
import { crossChannelReplyOrigin } from "./product-cross-channel-reply";
import { cardAnswer, questionnaireAnswerTarget, settledQuestionnaireRefusal } from "./questionnaire-answer";
import { answerQuestionnaireCard } from "./questionnaire-answer-inbox";
import { containsRawSayMarker } from "./raw-say-marker";
import { channelBlockSessionStub } from "./channel-block-session-sync";
import { normalizeDocumentRecoveryOpIds } from "@xmatrix/db";
import { postgresListSettledDocumentOpIds, postgresReadCollaborativeChannelBlock } from "./postgres-message-authority";
import {
  requireAuth, readBoundedRequestBody, requireAgentRunPermission, actorUserId, productCommandId,
  channelAppMentionsForPublicMessage, jsonErrors, requestErrorResponse,
} from "./index-shared";
import {
  appendChannelMessage, channelMessageCommand, channelMessageMove, channelMessageMoves,
  channelMessageResponse, channelMessageResult, inferAgentRunWorkBlockId, scheduleChannelLiveDelivery,
  committedEditCursorSpan, committedEditPostCommit, committedLiveRouting, committedWorkTarget,
} from "./channel-messages";
import { registerChannelInlineCommentRoutes } from "./index-routes-channel-inline-comments";
import { registerChannelSubscriptionRoutes } from "./index-routes-channel-subscriptions";

type MessageRouteContext = Context<{ Bindings: Env }, "/api/channels/:channelId/messages/:messageId/*">;
type MsgCtx = Context<{ Bindings: Env }>;
type Mutation = Exclude<Awaited<ReturnType<typeof messageMutationContext>>, Response>;

async function messageMutationContext(c: MessageRouteContext) {
  const channelId = c.req.param("channelId"), messageId = c.req.param("messageId");
  const authUser = await requireAuth(c.req.raw, c.env);
  const actor = await messageMutationActor(c.env, authUser, channelId);
  return actor instanceof Response ? actor : { ...actor, authUser, channelId, messageId };
}

function mutationMessageResponse(c: MessageRouteContext, mutation: Mutation, receipt: Record<string, unknown>, content: Record<string, unknown>): Response {
  const { messageId, channelId, from } = mutation;
  return c.json({ ok: true, message: { messageId, channelId, sequence: receipt.sequence, from, ...content } });
}

function moveActorSnapshot(mutation: Mutation): Record<string, unknown> {
  return { ...mutation.from, ...(mutation.run?.instanceId ? { instanceId: mutation.run.instanceId } : {}) };
}

function msgPlanError(c: MsgCtx, plan: { status: number; payload_json: string }) {
  return c.json(JSON.parse(plan.payload_json), plan.status as ContentfulStatusCode);
}

async function answerCard(c: MsgCtx, auth: AuthUser, channelId: string, target: ReturnType<typeof cardAnswer>): Promise<Response> {
  if (!target) return c.json({ error: "Invalid questionnaire answer" }, 400);
  if (auth.agentRun) return c.json({ error: "A person answers their own questionnaire" }, 403);
  const answered = await answerQuestionnaireCard(c.env, { channelId, messageId: target.cardMessageId, answers: target.answers, participant: { kind: "user", id: auth.id } });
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

  const append = async (
    c: Context<{ Bindings: Env }, "/api/channels/:channelId/messages" | "/api/channels/:channelId/document/append">,
    document: boolean,
  ) => {
    let authUser: AuthUser;
    try { authUser = await requireAuth(c.req.raw, c.env); }
    catch (error) { return requestErrorResponse(c, error); }
    try {
      const channelId = c.req.param("channelId");
      const rawSh = shieldJson(await c.req.json().catch(() => ({})));
      const normPlan = mbt.normalizeAppendMessageBody(rawSh.json, document);
      if (!normPlan.ok) return msgPlanError(c, normPlan);
      const rawBody = unshieldValue(JSON.parse(normPlan.payload_json), rawSh.shielded) as Record<string, unknown>;
      const body = rawBody as {
        afterMessageId?: string; underMessageId?: string; awaitsResponse?: boolean; readThroughSequence?: unknown;
        invocationSelections?: unknown; finalReplyExecutionId?: string; body?: string; clientMessageId?: string;
        voiceHandoff?: unknown; replyToMessageId?: string; appMentions?: ChannelAppMention[];
        metadata?: Record<string, unknown>; fold?: unknown; attachments?: unknown;
        senderAgentId?: string; senderAgentName?: string; senderAgentInstanceId?: string;
        senderRunId?: string; senderExecutionKey?: string; launch?: boolean; summonIntents?: unknown;
      };
      const voice = body.voiceHandoff === undefined ? undefined : voiceRequest(rawBody);
      if (body.voiceHandoff !== undefined && (!voice || authUser.agentRun || authUser.mcpApplication)) {
        return c.json({ error: "Invalid voice handoff" }, 400);
      }
      if (isQuestionnaireAnswerMetadata(body.metadata)) {
        return await answerCard(c, authUser, channelId, questionnaireAnswerTarget(body.metadata));
      }
      const message = channelAppMentionsForPublicMessage(body.body, body.appMentions);
      const principal = authUser.agentRun;
      const guardPlan = mbt.validateAppendMessageGuards(normPlan.payload_json, Boolean(principal));
      if (!guardPlan.ok) return msgPlanError(c, guardPlan);
      const { launch, afterMessageId, underMessageId } = JSON.parse(guardPlan.payload_json) as {
        launch: boolean; afterMessageId?: string; underMessageId?: string;
      };
      const transcript = !principal && !body.senderAgentId && body.launch === false && !launch &&
        voiceBlockOf(body.metadata) && isVoiceTranscriptBlock({ body: message.body });
      const unaddressed = transcript || launch || typeof body.body !== "string" ? [] : summonMentions(body.body);
      if (unaddressed.length) {
        const readPrincipal = principal ? { kind: "agent" as const, id: principal.agentId, agentSpaceId: principal.spaceId } : { kind: "user" as const, id: authUser.id };
        const channel = await getChannel(c.env, { channelId, principal: readPrincipal, purpose: "send-refusal" })
          .then((result) => result.channel as { instanceRecords?: InstanceRecord[] }).catch(() => null);
        return c.json({ error: agentInstanceRequiredMessage(unaddressed, channelPeerInstances(channel?.instanceRecords, principal?.instanceId ?? undefined)), code: "agent_instance_required" }, 400);
      }
      if (!readThroughSequenceValid(body.readThroughSequence)) {
        return c.json({ error: "readThroughSequence must be a non-negative safe integer" }, 400);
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
        return c.json({ error: "Sender identity does not match the Agent run token" }, 403);
      }
      const voiceMetadata = voice && !message.appMentions?.length ? await authorizeVoiceHandoff(c.env, channelId, authUser.id, voice) : undefined;
      if (voice && !voiceMetadata) return c.json({ error: "Voice handoff unavailable for this call or view" }, 403);
      const voiceReply = principal && body.finalReplyExecutionId && typeof message.body === "string"
        ? await resolveVoiceFinal(c.env, channelId, { kind: "agent", id: principal.agentId, agentSpaceId: principal.spaceId }, message.body, body.finalReplyExecutionId)
        : undefined;
      if (voiceReply) message.body = voiceReply.goodbye;
      const messageId = body.clientMessageId?.trim() || crypto.randomUUID();
      let attributedAgent: { agentId: string; agentName: string; runId: string; executionKey: string; instanceId: string } | undefined;
      if (!principal && typeof body.senderAgentId === "string" && body.senderAgentId.trim() && typeof body.senderRunId === "string" && body.senderRunId.trim() && typeof body.senderExecutionKey === "string" && body.senderExecutionKey.trim()) {
        const runResult = await runtimeRepository(c.env).getRun({ requestId: crypto.randomUUID(), runId: body.senderRunId.trim(), actorUserId: authUser.id }).catch(() => undefined);
        if (!runResult) return c.json({ error: "Sender identity does not match a live Agent run" }, 403);
        const run = runResult.run as Record<string, unknown>;
        if (!liveRunIsAdmitted(snapshotLiveRunFromProductGateway(run), { agentId: body.senderAgentId.trim(), channelId, executionKey: body.senderExecutionKey.trim() }, LIVE_RUN_LAUNCH_FIELDS)) {
          return c.json({ error: "Sender identity does not match a live Agent run" }, 403);
        }
        const attrPlan = mbt.resolveAttributedAgentRun(
          shieldJson(run).json, typeof body.senderAgentName === "string" ? body.senderAgentName : "",
          typeof body.senderAgentInstanceId === "string" ? body.senderAgentInstanceId : "",
          body.senderRunId, body.senderExecutionKey,
        );
        if (!attrPlan.ok) return msgPlanError(c, attrPlan);
        attributedAgent = JSON.parse(attrPlan.payload_json);
      }
      const idPlan = mbt.validateAgentAppendIdentity(
        Boolean(principal), principal?.instanceId ?? "", typeof body.senderAgentInstanceId === "string" ? body.senderAgentInstanceId : "",
        Boolean(attributedAgent), Boolean(principal || attributedAgent) && containsRawSayMarker(message.body),
      );
      if (!idPlan.ok) return msgPlanError(c, idPlan);
      const agentInstanceId = (JSON.parse(idPlan.payload_json) as { agentInstanceId: string }).agentInstanceId || undefined;
      const appendPrincipal = principal ? { kind: "agent" as const, id: principal.agentId } : attributedAgent ? { kind: "agent" as const, id: attributedAgent.agentId } : { kind: "user" as const, id: authUser.id };
      const liveAgentSessions = principal
        ? (await Promise.all(relayRuntimeCellsForOwners(c.env, [principal.ownerUserId]).map((cell) =>
            loadLiveAgentPresenceFromRuntime(cell, c.req.url, { agentId: principal.agentId, runId: principal.runId, instanceId: agentInstanceId!, channelId })))).flat()
        : [];
      const liveMessagePresentation = principal
        ? agentMessagePresentationForLiveBinding(liveAgentSessions, { agentId: principal.agentId, runId: principal.runId, instanceId: agentInstanceId!, channelId })
        : undefined;
      const normalizedAppendFold = body.fold === undefined || body.fold === null ? undefined : normalizeBlockFold(body.fold, message.body);
      if (body.fold !== undefined && body.fold !== null && !normalizedAppendFold) {
        return c.json({ error: "fold must specify defaultCollapsed: true and a non-empty summary" }, 400);
      }
      const senderProfile = !principal && !attributedAgent ? await readStoredProfile(c.env, authUser.id) : null;
      const senderName = senderProfile?.name || authUser.name || authUser.email || authUser.id;
      const cmdSh = shieldJson({
        commandId: productCommandId(c.req.raw, "append-message", messageId), messageId, channelId,
        messageBody: message.body, appendPrincipal, body, afterMessageId, underMessageId, launch,
        callerMetadata: callerMessageMetadata(body.metadata), voiceMetadata: voiceMetadata ?? null,
        transcript: Boolean(transcript), normalizedFold: normalizedAppendFold ?? null, foldMetadataKey: BLOCK_FOLD_METADATA_KEY,
        mcpApplication: authUser.mcpApplication ?? null, appMentions: message.appMentions ?? null,
        finalReplyVoiceAction: voiceReply?.voiceAction ?? null, principal: principal ?? null,
        attributedAgent: attributedAgent ?? null, agentInstanceId: agentInstanceId ?? "",
        liveMessagePresentation: liveMessagePresentation ?? null, authUserId: authUser.id,
        authUserEmail: authUser.email, senderName, avatarUrl: senderProfile ? senderProfile.image ?? undefined : authUser.avatarUrl,
      });
      const builtCmd = unshieldValue(JSON.parse(mbt.buildAppendCommandJson(cmdSh.json)), cmdSh.shielded) as {
        appMetadata: Record<string, unknown>; appendCommand: Record<string, unknown>;
      };
      const rawAgentSubmission = principal && agentInstanceId
        ? agentSendSubmissionCanonical({ channelId, messageId, agentId: principal.agentId, runId: principal.runId, instanceId: agentInstanceId }, rawBody)
        : null;
      const agentSendEvidence = rawAgentSubmission === null ? undefined : { agentSendFingerprint: await sha256Hex(rawAgentSubmission) };
      const result = await channelMessageResult(() => appendChannelMessage(c.env, channelId, builtCmd.appendCommand, agentSendEvidence));
      if (!result.ok) return result.response;

      const committed = result.payload;
      const committedSenderSnapshot = committed.senderSnapshot && typeof committed.senderSnapshot === "object" && !Array.isArray(committed.senderSnapshot)
        ? committed.senderSnapshot as Record<string, unknown> : undefined;
      const committedSender = committedSenderSnapshot
        ? productMessageSenderPresentation(committedSenderSnapshot, appendPrincipal.kind, appendPrincipal.id) : undefined;
      const postSh = shieldJson({
        committed, body, appMetadata: builtCmd.appMetadata, channelId, messageId, messageBody: message.body ?? "",
        afterMessageId, publicationEvidence: messagePublicationEvidence(committed), committedSender: committedSender ?? null,
        senderAgentId: principal?.agentId || attributedAgent?.agentId || "", senderAgentName: principal?.agentName || attributedAgent?.agentName || "",
        authUserId: authUser.id, authUserName: authUser.name || "", authUserEmail: authUser.email, authAvatarUrl: authUser.avatarUrl || "",
        actorUserId: actorUserId(authUser), senderKind: appendPrincipal.kind, senderId: appendPrincipal.id,
        senderInstanceId: agentInstanceId || attributedAgent?.instanceId || "", postCommitAt: new Date().toISOString(),
        senderRunId: principal?.runId || attributedAgent?.runId || "", isVoice: Boolean(voice),
        replyOrigin: crossChannelReplyOrigin(committed.replyOrigin) ?? null, workTarget: committedWorkTarget(committed) ?? null,
        appMentions: message.appMentions, voiceMetadata: voiceMetadata ?? null, isDocument: document,
      });
      const commitPlan = unshieldValue(JSON.parse(mbt.buildAppendCommitPlanJson(postSh.json)), postSh.shielded) as {
        shouldDeliverLive: boolean; liveDeliveryPayload: Record<string, unknown>;
        postCommitPayload: Record<string, unknown>; response: Record<string, unknown>;
      };
      if (commitPlan.shouldDeliverLive) {
        scheduleChannelLiveDelivery(c.env, (task) => c.executionCtx.waitUntil(task), channelId, commitPlan.liveDeliveryPayload, committedLiveRouting(committed));
      }
      let commandRefusals: string[] = [];
      if (!transcript && typeof message.body === "string") {
        const postCommit = dispatchProductMessagePostCommit({
          env: c.env, ...commitPlan.postCommitPayload,
          scheduleBackground: (task) => { try { c.executionCtx.waitUntil(task); } catch { /* no ExecutionContext outside Workers */ } },
        } as Parameters<typeof dispatchProductMessagePostCommit>[0]);
        if (voice || productMessageControlFinishesBeforeResponse(message.body)) commandRefusals = (await postCommit).refusals;
        else c.executionCtx.waitUntil(postCommit.catch(() => undefined));
      }
      if (authUser.agentRun) {
        const writtenLen = (message.body ?? "").length;
        recordChannelBlockAttention(c, authUser.agentRun, channelId, messageId, "writing", { charOffset: writtenLen, charEnd: writtenLen });
      }
      return c.json(commandRefusals.length ? { ...commitPlan.response, commandRefusals } : commitPlan.response);
    } catch (error) {
      return requestErrorResponse(c, error);
    }
  };
  app.post("/api/channels/:channelId/messages", c => append(c, false));
  app.post("/api/channels/:channelId/document/append", c => append(c, true));

  app.post("/api/channels/:channelId/messages/:messageId/attachments", async (c) => {
    try {
      const authUser = await requireAuth(c.req.raw, c.env);
      const channelId = c.req.param("channelId"), messageId = c.req.param("messageId");
      const runPrincipal = authUser.agentRun ? await requireAgentRunPermission(c.env, authUser, AGENT_RUN_PERMISSION_CHANNEL_ATTACHMENTS_WRITE) : undefined;
      if (runPrincipal && channelId !== runPrincipal.channelId) await requireAgentRunChannelDelegation(c.env, runPrincipal, [channelId]);
      const body = (await c.req.json().catch(() => ({}))) as { attachments?: unknown };
      return channelMessageResponse(() => channelMessageCommand(c.env, channelId, "message-attachment", {
        commandId: productCommandId(c.req.raw, "message-attachment", `${messageId}:${runPrincipal?.agentId || authUser.id}`),
        channelId, messageId, attachments: body.attachments, actorUserId: actorUserId(authUser),
        principal: runPrincipal
          ? { kind: "agent", id: runPrincipal.agentId, writeProof: { runId: runPrincipal.runId, instanceId: runPrincipal.instanceId ?? "", executionKey: runPrincipal.executionKey } }
          : { kind: "user", id: authUser.id },
      }));
    } catch (error) { return requestErrorResponse(c, error); }
  });

  app.post("/api/channels/:channelId/messages/:messageId/reactions", (c) => jsonErrors(c, async () => {
    const mutation = await messageMutationContext(c);
    if (mutation instanceof Response) return mutation;
    const { authUser, channelId, messageId, run, principal } = mutation;
    const body = (await c.req.json().catch(() => ({}))) as { emoji?: string };
    return channelMessageResponse(() => channelMessageCommand(c.env, channelId, "message-reaction", {
      commandId: productCommandId(c.req.raw, "message-reaction", `${messageId}:${principal.id}:${body.emoji || ""}`),
      channelId, messageId, emoji: body.emoji, reactorLabel: run ? run.agentName : authUser.name || authUser.email,
      ...(run ? {} : { actorUserId: authUser.id }), principal,
    }));
  }));

  for (const subscription of [
    { path: "pull-requests", subject: "a pull request", command: "pull-request-subscribe", subscribe: subscribeRunToPullRequest,
      invalid: (error: unknown) => error instanceof ChannelActivityInvalid ? { error: "A pull request is named by its https://github.com/<owner>/<repo>/pull/<n> URL", code: "invalid_pull_request_url" } : undefined },
    { path: "workflow-runs", subject: "a workflow run", command: "workflow-run-subscribe", subscribe: subscribeRunToWorkflowRun,
      invalid: (error: unknown) => error instanceof WorkflowRunUrlInvalid ? { error: error.message, code: "invalid_workflow_run_url" } : undefined },
  ]) {
    app.post(`/api/channels/:channelId/${subscription.path}`, (c) => jsonErrors(c, async () => {
      const authUser = await requireAuth(c.req.raw, c.env);
      const channelId = c.req.param("channelId");
      const actor = await messageMutationActor(c.env, authUser, channelId);
      if (actor instanceof Response) return actor;
      const run = actor.run;
      if (!run) return c.json({ error: `Subscribing to ${subscription.subject} requires an Agent Run`, code: "agent_run_required" }, 403);
      const body = (await c.req.json().catch(() => ({}))) as { url?: unknown; underMessageId?: unknown; afterMessageId?: unknown; anchorMessageId?: unknown };
      const placementPlan = mbt.parsePlacementAnchorsJson(shieldJson({ afterMessageId: body.afterMessageId, underMessageId: body.underMessageId ?? body.anchorMessageId }).json, false);
      if (!placementPlan.ok) return c.json({ error: placementPlan.error, code: "invalid_placement_anchor" }, 400);
      const placement = JSON.parse(placementPlan.payload_json) as { afterMessageId?: string; underMessageId?: string };
      const effectiveUnderMessageId = placement.underMessageId === undefined && placement.afterMessageId === undefined && run.instanceId
        ? await inferAgentRunWorkBlockId(c.env, { channelId, instanceId: run.instanceId, principal: { kind: "agent", id: run.agentId, agentSpaceId: run.spaceId } })
        : placement.underMessageId;
      try {
        return c.json({ ok: true, ...await subscription.subscribe(c.env, {
          spaceId: run.spaceId, channelId, ownerUserId: run.ownerUserId, url: body.url, subscriberInstanceId: run.instanceId,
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

  const handleSpaceFlowSubscription = async (c: MsgCtx, forcedEnabled?: boolean) => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    if (!channelId) return c.json({ error: "channelId is required", code: "invalid_channel_id" }, 400);
    const actor = await messageMutationActor(c.env, authUser, channelId);
    if (actor instanceof Response) return actor;
    const plan = mbt.planSpaceFlowSubscription(
      channelId, forcedEnabled !== undefined, forcedEnabled === true,
      shieldJson(await c.req.json().catch(() => ({}))).json, SPACE_CONNECTOR.events!.singleSource!,
    );
    if (!plan.ok) return msgPlanError(c, plan);
    const { enabled, source, action, subscription } = JSON.parse(plan.payload_json) as {
      enabled: boolean; source: string; action: string; subscription: string;
    };
    const input = {
      env: c.env, channelId, actorUserId: actor.run ? actor.run.ownerUserId : authUser.id,
      messageId: productCommandId(c.req.raw, `space-${source}-${action}`), body: `@${SPACE_CONNECTOR.id}:${action}:${source}`,
    };
    const statement = parseConnectorSubscription(SPACE_CONNECTOR, input.body);
    if (!statement?.ok) throw new Error("Invalid built-in subscription");
    const scope = await commandScope(SPACE_CONNECTOR, input);
    if (typeof scope === "string" || (actor.run && actor.run.spaceId !== scope.spaceId)) {
      return c.json({ error: "Channel not found", code: "channel_not_found" }, 404);
    }
    const result = await applyConnectorSubscription(SPACE_CONNECTOR, input, scope, statement, "", SPACE_SUBSCRIPTIONS);
    if (result.status !== "completed") return c.json({ error: result.summary }, 400);
    return c.json({ ok: true, enabled, subscription, wokenInstanceIds: result.wokenInstanceIds ?? [] });
  };
  app.post("/api/channels/:channelId/space-flows", (c) => jsonErrors(c, () => handleSpaceFlowSubscription(c)));
  app.delete("/api/channels/:channelId/space-flows", (c) => jsonErrors(c, () => handleSpaceFlowSubscription(c, false)));
  registerChannelSubscriptionRoutes(app);

  app.patch("/api/channels/:channelId/messages/:messageId", (c) => jsonErrors(c, async () => {
    const mutation = await messageMutationContext(c);
    if (mutation instanceof Response) return mutation;
    const { channelId, messageId, principal } = mutation;
    const body = (await c.req.json().catch(() => ({}))) as {
      body?: string; baseBody?: unknown; voiceTranscript?: unknown; fold?: unknown;
      expectedEntityVersion?: unknown; sourceExecutionId?: string; invocationSelections?: unknown; recoveryOpIds?: unknown;
    };
    let recoveryOpIds: readonly string[] = [];
    if (body.recoveryOpIds !== undefined) {
      try { recoveryOpIds = normalizeDocumentRecoveryOpIds(body.recoveryOpIds); }
      catch (error) { return c.json({ error: error instanceof Error ? error.message : "recoveryOpIds is invalid" }, 400); }
    }
    const editPlan = mbt.validateMessageEditBody(shieldJson(body).json, principal.kind, containsRawSayMarker(body.body));
    if (!editPlan.ok) return msgPlanError(c, editPlan);
    const { expectedEntityVersion, sourceExecutionId } = JSON.parse(editPlan.payload_json) as {
      expectedEntityVersion?: number; sourceExecutionId?: string;
    };
    const result = await channelMessageResult(() => channelMessageCommand(c.env, channelId, "edit-message", {
      commandId: productCommandId(c.req.raw, "edit-message"), messageId, channelId,
      ...(body.voiceTranscript !== undefined ? { voiceTranscript: body.voiceTranscript } : {}),
      ...(body.body !== undefined ? { body: body.body } : {}),
      ...(body.fold !== undefined ? { fold: body.fold } : {}),
      ...(typeof body.baseBody === "string" ? { baseBody: body.baseBody } : {}),
      ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}),
      actorSnapshot: moveActorSnapshot(mutation),
      ...(sourceExecutionId ? { sourceExecutionId } : {}),
      ...(principal.kind === "user" && body.invocationSelections !== undefined ? { invocationSelections: body.invocationSelections } : {}),
      ...(recoveryOpIds.length > 0 ? { recoveryOpIds } : {}),
      principal,
    }));
    if (!result.ok) return result.response;
    const editPostCommit = committedEditPostCommit(result.payload);
    if (editPostCommit) await scheduleBestEffortPostCommit(c, dispatchProductMessageEditPostCommit({ env: c.env, ...editPostCommit }));
    const shPayload = shieldJson(result.payload);
    const fallbackSh = shieldJson(typeof body.body === "string" ? body.body : "");
    const shaped = unshieldValue(JSON.parse(mbt.shapeMessageEditContentJson(shPayload.json, JSON.parse(fallbackSh.json))), shPayload.shielded || fallbackSh.shielded) as {
      committedBody: string; content: Record<string, unknown>;
    };
    const editSpan = committedEditCursorSpan(result.payload) ?? { charOffset: shaped.committedBody.length, charEnd: shaped.committedBody.length };
    recordChannelBlockAttention(c, mutation.run, channelId, messageId, "editing", editSpan);
    return mutationMessageResponse(c, mutation, result.payload, shaped.content);
  }));

  app.get("/api/channels/:channelId/messages/:messageId/settled-ops", (c) => jsonErrors(c, async () => {
    const mutation = await messageMutationContext(c);
    if (mutation instanceof Response) return mutation;
    const expanded = mbt.expandSettledOpIds(c.req.queries("opIds") ?? []);
    let opIds: readonly string[];
    try { opIds = normalizeDocumentRecoveryOpIds(expanded); }
    catch (error) { return c.json({ error: error instanceof Error ? error.message : "opIds is invalid" }, 400); }
    const result = await channelMessageResult(() => postgresListSettledDocumentOpIds(c.env, { channelId: mutation.channelId, blockId: mutation.messageId, principal: mutation.principal, opIds }));
    return result.ok ? c.json(result.payload, 200, { "cache-control": "private, no-store" }) : result.response;
  }));

  app.post("/api/channels/:channelId/blocks/:blockId/yjs", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const reqPlan = mbt.validateBlockYjsRequest(Boolean(authUser.agentRun), shieldJson(await c.req.json().catch(() => ({}))).json, CHANNEL_BLOCK_YJS_FRAGMENT);
    if (!reqPlan.ok) return msgPlanError(c, reqPlan);
    const channelId = c.req.param("channelId"), blockId = c.req.param("blockId");
    const actor = await messageMutationActor(c.env, authUser, channelId);
    if (actor instanceof Response) return actor;
    const block = await channelMessageResult(async () => ({ ...await postgresReadCollaborativeChannelBlock(c.env, { channelId, blockId, principal: actor.principal }) }));
    if (!block.ok) return block.response;
    const canEdit = block.payload.canEdit === true, entityVersion = Number(block.payload.entityVersion ?? 0);
    const stub = channelBlockSessionStub(c.env, channelId, blockId);
    if (!stub) return c.json({ error: "Live block co-editing sessions are unavailable", code: "channel_block_session_unavailable" }, 503);
    const ticket = `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll("-", "");
    const registered = await stub.fetch(new Request("https://page-session/internal/channel-block/ticket", {
      method: "POST", headers: { "content-type": "application/json" },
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
    if (!registered.ok) return c.json({ error: "Block co-editing session is unavailable", code: "channel_block_session_unavailable" }, 503);
    const response: ChannelBlockYjsTicketResponse = {
      protocol: `${CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX}${ticket}`, socketPath: channelBlockYjsSocketPath(channelId, blockId),
      canEdit, entityVersion, fragment: CHANNEL_BLOCK_YJS_FRAGMENT, heartbeat: CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
    };
    return c.json(response, 200, { "cache-control": "no-store" });
  }));

  app.get("/ws/channels/:channelId/blocks/:blockId/yjs", async (c) => {
    const wsPlan = mbt.validateBlockYjsWsUpgrade(c.req.header("Upgrade") ?? "", c.req.header("sec-websocket-protocol") ?? "", CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX);
    if (!wsPlan.ok) return msgPlanError(c, wsPlan);
    const stub = channelBlockSessionStub(c.env, c.req.param("channelId"), c.req.param("blockId"));
    if (!stub) return c.json({ error: "Live block co-editing sessions are unavailable" }, 503);
    const headers = new Headers(c.req.raw.headers);
    headers.set("x-xmatrix-channel-block-ticket", JSON.parse(wsPlan.payload_json).ticket);
    return stub.fetch(new Request("https://page-session/ws-channel-block", { headers }));
  });

  const executeMove = async (c: MessageRouteContext, kind: "move-message" | "revert-message-move", isRevert: boolean) => {
    const mutation = await messageMutationContext(c);
    if (mutation instanceof Response) return mutation;
    const plan = mbt.validateMoveMessageRequest(shieldJson(await c.req.json().catch(() => ({}))).json, c.req.query("expectedEntityVersion") ?? "", isRevert);
    if (!plan.ok) return msgPlanError(c, plan);
    const { channelId, messageId, principal } = mutation;
    const result = await channelMessageResult(() => channelMessageMove(c.env, channelId, kind, {
      commandId: productCommandId(c.req.raw, kind), channelId, messageId, principal, actorSnapshot: moveActorSnapshot(mutation),
      ...JSON.parse(plan.payload_json),
    }));
    if (!result.ok) return result.response;
    recordChannelBlockAttention(c, mutation.run, channelId, messageId, "editing");
    return c.json({ ok: true, ...result.payload });
  };
  app.post("/api/channels/:channelId/messages/:messageId/move", (c) => jsonErrors(c, () => executeMove(c, "move-message", false)));
  app.post("/api/channels/:channelId/messages/:messageId/move/revert", (c) => jsonErrors(c, () => executeMove(c, "revert-message-move", true)));

  app.get("/api/channels/:channelId/messages/:messageId/moves", (c) => jsonErrors(c, async () => {
    const mutation = await messageMutationContext(c);
    if (mutation instanceof Response) return mutation;
    const limit = mbt.parsePositiveIntQuery(c.req.query("limit") ?? "");
    const result = await channelMessageResult(() => channelMessageMoves(c.env, {
      channelId: mutation.channelId, messageId: mutation.messageId, principal: mutation.principal, ...(limit >= 1 ? { limit } : {}),
    }));
    if (!result.ok) return result.response;
    recordChannelBlockAttention(c, mutation.run, mutation.channelId, mutation.messageId, "reading");
    return c.json(result.payload, 200, { "cache-control": "private, no-store" });
  }));

  app.delete("/api/channels/:channelId/messages/:messageId", (c) => jsonErrors(c, async () => {
    const mutation = await messageMutationContext(c);
    if (mutation instanceof Response) return mutation;
    const { channelId, messageId, principal } = mutation;
    const delPlan = mbt.validateDeleteMessageQuery(c.req.query("permanent") ?? "", c.req.query("expectedEntityVersion") ?? "");
    if (!delPlan.ok) return msgPlanError(c, delPlan);
    const { permanent, commandKind, expectedEntityVersion } = JSON.parse(delPlan.payload_json) as {
      permanent: boolean; commandKind: "delete-message" | "recall-message"; expectedEntityVersion?: number;
    };
    const result = await channelMessageResult(() => channelMessageCommand(c.env, channelId, commandKind, {
      commandId: productCommandId(c.req.raw, commandKind), messageId, channelId,
      ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}), principal,
    }));
    if (!result.ok) return result.response;
    if (principal.kind === "user") {
      const committedAt = typeof result.payload.committedAt === "string" ? result.payload.committedAt : undefined;
      await scheduleBestEffortPostCommit(c, dispatchProductMessageTombstonePostCommit({ env: c.env, channelId, messageId, actorUserId: principal.id, ...(committedAt ? { committedAt } : {}) }));
    }
    return mutationMessageResponse(c, mutation, result.payload, {
      body: "", sentAt: result.payload.committedAt, ...(permanent ? { deletedAt: result.payload.committedAt } : { recalledAt: result.payload.committedAt }),
    });
  }));
  registerChannelInlineCommentRoutes(app);
}
