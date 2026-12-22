import type { Context, Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import {
  classifyCrystallizeTarget, formatChannelCommentResolveMessage,
  type ChannelDocumentCommentUpdateRequest, messagePublicationEvidence,
  parseChannelInlineCommentCreateRequest, parseChannelInlineCommentCrystallizeRequest,
  parseChannelInlineCommentReplyRequest, parseChannelInlineCommentUpdateRequest,
  selectCommentResolverAgent, summonMentions, withInlineCommentStatus, type InstanceRecord,
} from "@xmatrix/protocol";
import * as mbt from "#mbt/http_routes_core";
import { shieldJson, shieldText, unshieldValue } from "./mbt-json";
import { agentInstanceRequiredMessage, channelPeerInstances } from "./agent-launch-context";
import { messageMutationActor } from "./agent-run-channel-delegation";
import type { AuthUser } from "./auth";
import {
  deriveInlineCommentMessageId, evaluateCrystallizePlan, findIdempotentInlineMessageReplay,
  inlineCommentAuthorLike, resolveInlineCommentTarget, resolveInlineCommentThread,
  type ChannelInlineCommentMessageRow,
} from "./channel-inline-comments";
import {
  appendChannelMessage, channelMessageCommand, channelMessageHistory, channelMessageResult,
  committedLiveRouting, committedWorkTarget, scheduleChannelLiveDelivery,
} from "./channel-messages";
import { loadChannelResolverInstances, notifyDocumentCommentAgents, updateDocumentThread } from "./document-comment-delivery";
import { createFlowDocumentComment, readAuthorizedDocumentComment } from "./channel-document-comments-store";
import { projectHistoryPayloadWindow, readSelectionHistory } from "./channel-document-window";
import { publishDocumentCommentsChanged } from "./channel-live-judgment";
import { DocumentTransactionHttpError } from "./document-transactions";
import { readStoredProfile } from "./human-profile-store";
import { actorUserId, jsonErrors, productCommandId, requireAuth } from "./index-shared";
import { productMessageSenderPresentation } from "./message-sender-presentation";
import { crossChannelReplyOrigin } from "./product-cross-channel-reply";
import { dispatchProductMessagePostCommit, productMessageControlFinishesBeforeResponse } from "./product-message-post-commit";
import { containsRawSayMarker } from "./raw-say-marker";
import { relayRuntimeCellsForOwners } from "./relay-authority-locator";
import { recordChannelBlockAttention } from "./runtime-transport/agent-attention";
import { agentMessagePresentationForLiveBinding, loadLiveAgentPresenceFromRuntime } from "./runtime-transport/agent-presence-snapshot";
import { getChannel } from "./space-reads";
import type { Env } from "./types";

export { loadChannelResolverInstances };

const NO_STORE = { "cache-control": "private, no-store" };
const MAX_INLINE_COMMENT_WINDOW = 200;

type RouteContext = Context<{ Bindings: Env }>;
type MutationActor = Exclude<Awaited<ReturnType<typeof messageMutationActor>>, Response>;

function scheduleBackgroundTask(c: RouteContext, task: Promise<unknown>): void {
  try {
    if (typeof c.executionCtx?.waitUntil === "function") { c.executionCtx.waitUntil(task.catch(() => undefined)); return; }
  } catch { /* Hono throws when executionCtx is unavailable in unit tests */ }
  void task.catch(() => undefined);
}

async function readChannelCommentRows(
  env: Env, channelId: string, principal: MutationActor["principal"],
): Promise<{ readonly ok: true; readonly rows: ChannelInlineCommentMessageRow[] } | { readonly ok: false; readonly response: Response }> {
  const result = await channelMessageResult(() =>
    channelMessageHistory(env, { channelId, principal, order: "position", limit: MAX_INLINE_COMMENT_WINDOW }));
  if (!result.ok) return result;
  return { ok: true, rows: Array.isArray(result.payload.messages) ? [...(result.payload.messages as ChannelInlineCommentMessageRow[])] : [] };
}

export async function commitChannelInlineMessage(
  c: RouteContext,
  input: {
    readonly authUser: AuthUser; readonly actor: MutationActor; readonly channelId: string; readonly body: string;
    readonly underMessageId?: string; readonly afterMessageId?: string; readonly launch?: boolean; readonly wait?: boolean;
    readonly finalForExecutionId?: string; readonly commandPrefix: string; readonly existingRows?: readonly ChannelInlineCommentMessageRow[];
  },
): Promise<{ readonly ok: true; readonly messageId: string; readonly sequence: number } | { readonly ok: false; readonly response: Response }> {
  const { authUser, actor, channelId, body, underMessageId, afterMessageId } = input;
  const principal = authUser.agentRun;
  const launch = input.launch === true;
  if (principal && containsRawSayMarker(body)) {
    const pre = mbt.planInlineMessagePrecheck(true, Boolean(principal.instanceId), true, false, "");
    return { ok: false, response: c.json(JSON.parse(pre.payload_json), pre.status as ContentfulStatusCode) };
  }
  const unaddressed = launch ? [] : summonMentions(body);
  if (unaddressed.length > 0) {
    const channel = await getChannel(c.env, { channelId, principal: actor.principal, purpose: "send-refusal" })
      .then((result) => result.channel as { instanceRecords?: InstanceRecord[] }).catch(() => null);
    const peers = channelPeerInstances(channel?.instanceRecords, principal?.instanceId ?? undefined);
    return { ok: false, response: c.json({ error: agentInstanceRequiredMessage(unaddressed, peers), code: "agent_instance_required" }, 400) };
  }
  const precheck = mbt.planInlineMessagePrecheck(
    Boolean(principal), Boolean(principal?.instanceId), false,
    input.finalForExecutionId !== undefined, input.finalForExecutionId ?? "",
  );
  if (!precheck.ok) {
    return { ok: false, response: c.json(JSON.parse(precheck.payload_json), precheck.status as ContentfulStatusCode) };
  }

  const agentInstanceId = principal?.instanceId;
  const callerKey = c.req.raw.headers.get("x-xmatrix-idempotency-key")?.trim();
  const deterministicMessageId = callerKey
    ? await deriveInlineCommentMessageId({ channelId, commandPrefix: input.commandPrefix, idempotencyKey: callerKey })
    : null;
  if (deterministicMessageId && input.existingRows) {
    const replay = findIdempotentInlineMessageReplay(input.existingRows, deterministicMessageId, body);
    if (replay?.kind === "conflict") {
      return { ok: false, response: c.json({ error: "Command id was reused", code: "idempotency_conflict" }, 409) };
    }
    if (replay?.kind === "match") return { ok: true, messageId: replay.messageId, sequence: replay.sequence };
  }
  const messageId = deterministicMessageId ?? crypto.randomUUID();
  const liveAgentSessions = principal
    ? (await Promise.all(relayRuntimeCellsForOwners(c.env, [principal.ownerUserId]).map((cell) =>
        loadLiveAgentPresenceFromRuntime(cell, c.req.url, { agentId: principal.agentId, runId: principal.runId, instanceId: agentInstanceId!, channelId })))).flat()
    : [];
  const liveMessagePresentation = principal
    ? agentMessagePresentationForLiveBinding(liveAgentSessions, { agentId: principal.agentId, runId: principal.runId, instanceId: agentInstanceId!, channelId })
    : undefined;
  const senderProfile = !principal ? await readStoredProfile(c.env, authUser.id) : null;
  const senderName = senderProfile?.name || authUser.name || authUser.email || authUser.id;
  const cmdIn = shieldJson({
    commandId: productCommandId(c.req.raw, input.commandPrefix, messageId),
    messageId, channelId, body, afterMessageId, underMessageId,
    finalForExecutionId: input.finalForExecutionId, wait: input.wait, launch,
    principal: actor.principal, agentRun: principal ?? null, agentInstanceId: agentInstanceId ?? "",
    liveMessagePresentation: liveMessagePresentation ?? null,
    authUserId: authUser.id, authUserEmail: authUser.email, senderName,
    avatarUrl: senderProfile ? senderProfile.image ?? undefined : authUser.avatarUrl,
  });
  const appendCommand = unshieldValue(JSON.parse(mbt.buildInlineAppendCommandJson(cmdIn.json)), cmdIn.shielded);
  const result = await channelMessageResult(() => appendChannelMessage(c.env, channelId, appendCommand));
  if (!result.ok) return result;

  const committed = result.payload;
  const committedSenderSnapshot = committed.senderSnapshot && typeof committed.senderSnapshot === "object" && !Array.isArray(committed.senderSnapshot)
    ? (committed.senderSnapshot as Record<string, unknown>) : undefined;
  const committedSender = committedSenderSnapshot
    ? productMessageSenderPresentation(committedSenderSnapshot, actor.principal.kind, actor.principal.id) : undefined;
  const postIn = shieldJson({
    committed, channelId, messageId, body, afterMessageId,
    publicationEvidence: messagePublicationEvidence(committed),
    committedSender: committedSender ?? null, hasPrincipal: Boolean(principal),
    agentId: principal?.agentId ?? "", agentName: principal?.agentName ?? "",
    authUserId: authUser.id, authUserEmail: authUser.email, senderName,
    actorUserId: actorUserId(authUser), senderKind: actor.principal.kind, senderId: actor.principal.id,
    committedAt: new Date().toISOString(), agentInstanceId: agentInstanceId ?? "",
    senderRunId: principal?.runId ?? "", replyOrigin: crossChannelReplyOrigin(committed.replyOrigin) ?? null,
    workTarget: committedWorkTarget(committed) ?? null, hasFinalForExecutionId: Boolean(input.finalForExecutionId),
  });
  const postPlan = unshieldValue(JSON.parse(mbt.buildInlinePostCommitPlanJson(postIn.json)), postIn.shielded) as {
    sequence: number; liveDeliveryPayload: Record<string, unknown>; postCommitPayload: Record<string, unknown>;
  };

  scheduleChannelLiveDelivery(c.env, (task) => scheduleBackgroundTask(c, task), channelId, postPlan.liveDeliveryPayload, committedLiveRouting(committed));
  const postCommit = dispatchProductMessagePostCommit({
    env: c.env, ...postPlan.postCommitPayload, scheduleBackground: (task) => scheduleBackgroundTask(c, task),
  } as Parameters<typeof dispatchProductMessagePostCommit>[0]);
  if (productMessageControlFinishesBeforeResponse(body)) await postCommit;
  else scheduleBackgroundTask(c, postCommit);
  if (principal) recordChannelBlockAttention(c, principal, channelId, messageId, "writing");
  return { ok: true, messageId, sequence: postPlan.sequence };
}

async function resolveInlineCommentRequest<T>(c: RouteContext, parseBody: (raw: unknown) => T | undefined, invalidMessage: string) {
  const channelId = c.req.param("channelId") ?? "";
  const authUser = await requireAuth(c.req.raw, c.env);
  const raw = shieldText(await c.req.text());
  const parsed = mbt.parseOptionalInlineRequestJson(raw.text, invalidMessage);
  if (!parsed.ok) return { ok: false as const, response: c.json(JSON.parse(parsed.payload_json), parsed.status as ContentfulStatusCode) };
  const decoded = unshieldValue(JSON.parse(parsed.payload_json), raw.shielded) as { hasValue: boolean; value?: unknown };
  const input = parseBody(decoded.hasValue ? decoded.value : undefined);
  if (!input) return { ok: false as const, response: c.json({ error: invalidMessage, code: "invalid_request" }, 400) };
  const actor = await messageMutationActor(c.env, authUser, channelId);
  if (actor instanceof Response) return { ok: false as const, response: actor };
  return { ok: true as const, authUser, actor, channelId, input };
}

interface InlineOptions { finalForExecutionId?: string; wait?: boolean; launch?: boolean; note?: string; body?: string; }

function inlineCommand(c: RouteContext, actor: MutationActor, input: InlineOptions) {
  const plan = mbt.planInlineCommandOptions(
    Boolean(actor.run), Boolean(input.finalForExecutionId), input.finalForExecutionId ?? "",
    containsRawSayMarker(input.body ?? input.note ?? ""),
  );
  if (!plan.ok) throw new DocumentTransactionHttpError(plan.code, plan.status as 400 | 403, plan.error);
  return {
    key: productCommandId(c.req.raw, "inline-comment"),
    input: [c.req.method, c.req.path, input],
    finalForExecutionId: input.finalForExecutionId, wait: input.wait,
  };
}

async function inlineWindow(env: Env, channelId: string, actor: MutationActor, first?: string, last?: string) {
  const history = await readSelectionHistory(env, {
    channelId, principal: actor.principal, limit: MAX_INLINE_COMMENT_WINDOW, order: "position",
    ...(first ? { documentEndpoints: [first, last ?? first] as const } : {}),
  });
  return projectHistoryPayloadWindow(channelId, history);
}

async function resolveInlineCommentThreadRequest<T extends InlineOptions>(
  c: RouteContext, parseBody: (raw: unknown) => T | undefined, invalidMessage: string,
  action: (input: T) => ChannelDocumentCommentUpdateRequest,
) {
  const ctx = await resolveInlineCommentRequest(c, parseBody, invalidMessage);
  if (!ctx.ok) return ctx;
  const { authUser, channelId, actor, input } = ctx;
  const commentId = c.req.param("commentId") ?? "";
  const row = await readAuthorizedDocumentComment(c.env, { channelId, commentId, authUser, principal: actor.principal });
  if (row) {
    const window = await inlineWindow(c.env, channelId, actor, row.anchorBlockId ?? undefined, row.endBlockId ?? undefined);
    const update = action(input);
    const result = await updateDocumentThread(c.env, {
      channelId, commentId, authUser, actor, window, update, note: input.note, launch: input.launch,
      command: inlineCommand(c, actor, input), authorLabel: String(actor.from.label || actor.principal.id),
    });
    if (!result) throw new DocumentTransactionHttpError("comment_not_found", 404, "Discussion was removed");
    const sh = shieldJson(result);
    const shaped = mbt.shapeInlineThreadUpdateResponse(sh.json, update.action, update.action === "crystallize" ? (update.to ?? "") : "");
    return { ok: false as const, response: c.json(unshieldValue(JSON.parse(shaped.payload_json), sh.shielded), shaped.status as ContentfulStatusCode, NO_STORE) };
  }
  const loaded = await readChannelCommentRows(c.env, channelId, actor.principal);
  if (!loaded.ok) return loaded;
  const thread = resolveInlineCommentThread(loaded.rows, commentId);
  if (!thread.ok) return { ok: false as const, response: c.json({ error: thread.error, code: thread.code }, thread.status) };
  return { ...ctx, thread, rows: loaded.rows };
}

export async function commitCrystallizeTriggerMessage(
  c: RouteContext,
  input: {
    readonly authUser: AuthUser; readonly actor: MutationActor; readonly channelId: string; readonly body: string;
    readonly placement?: { readonly underMessageId?: string; readonly afterMessageId?: string };
    readonly effectiveLaunch: boolean; readonly wait?: boolean; readonly finalForExecutionId?: string;
    readonly commandPrefix: string; readonly existingRows?: readonly ChannelInlineCommentMessageRow[];
    readonly onFailure?: () => Promise<void>;
  },
) {
  const scopedFinal = mbt.scopeCrystallizeFinalId(
    input.finalForExecutionId ?? "", input.channelId, input.authUser.agentRun?.channelId ?? "",
  ) || undefined;
  try {
    const committed = await commitChannelInlineMessage(c, {
      authUser: input.authUser, actor: input.actor, channelId: input.channelId, body: input.body,
      ...input.placement, ...(input.effectiveLaunch ? { launch: true } : {}),
      ...(input.wait !== undefined ? { wait: input.wait } : {}),
      ...(scopedFinal ? { finalForExecutionId: scopedFinal } : {}),
      commandPrefix: input.commandPrefix, ...(input.existingRows ? { existingRows: input.existingRows } : {}),
    });
    if (!committed.ok && input.onFailure) await input.onFailure();
    return committed;
  } catch (error) {
    if (input.onFailure) await input.onFailure();
    throw error;
  }
}

async function editCommentRootBody(
  c: RouteContext,
  input: { readonly channelId: string; readonly messageId: string; readonly actor: MutationActor; readonly commandId: string; readonly body: string; readonly baseBody: string },
) {
  const actorSnapshot = { ...input.actor.from, ...(input.actor.run?.instanceId ? { instanceId: input.actor.run.instanceId } : {}) };
  return await channelMessageResult(() =>
    channelMessageCommand(c.env, input.channelId, "edit-message", {
      commandId: input.commandId, messageId: input.messageId, channelId: input.channelId,
      body: input.body, baseBody: input.baseBody, actorSnapshot, principal: input.actor.principal,
    }));
}

/** Translate old CLI addressing and receipts at the edge. Fenced threads remain readable and actionable. */
export function registerChannelInlineCommentRoutes(app: Hono<{ Bindings: Env }>): void {
  app.post("/api/channels/:channelId/inline-comments", (c) => jsonErrors(c, async () => {
    const ctx = await resolveInlineCommentRequest(c, parseChannelInlineCommentCreateRequest, "Invalid inline comment request (quote and body are required)");
    if (!ctx.ok) return ctx.response;
    const { authUser, actor, channelId, input } = ctx;
    const window = await inlineWindow(c.env, channelId, actor, input.targetMessageId);
    const rows = window.chunks.map(chunk => ({ messageId: chunk.chunkId, body: chunk.body, sequence: chunk.sequence }));
    const target = resolveInlineCommentTarget(rows, { ...(input.targetMessageId ? { targetMessageId: input.targetMessageId } : {}), quote: input.quote, ...(input.contextBefore ? { contextBefore: input.contextBefore } : {}), ...(input.contextAfter ? { contextAfter: input.contextAfter } : {}) });
    if (!target.ok) return c.json({ error: target.error, code: target.code, ...(target.matchCount !== undefined ? { matchCount: target.matchCount } : {}) }, target.status);
    const { range, targetMessageId } = target, body = rows.find(row => row.messageId === targetMessageId)!.body;
    const comment = await createFlowDocumentComment(c.env, {
      channelId, actor, window, anchorBlockId: targetMessageId, command: inlineCommand(c, actor, input),
      payload: { charStart: range.start, charEnd: range.end, quote: body.slice(range.start, range.end), body: input.body, authorLabel: String(actor.from.label || actor.principal.id), authorKind: actor.principal.kind, status: "open", createdAt: new Date().toISOString(), replies: [] },
    });
    if (!comment.reused) await publishDocumentCommentsChanged(c.env, channelId);
    const delivery = comment.reused ? {} : await notifyDocumentCommentAgents(c.env, { channelId, actor, authUser, window, comment, body: input.body, launch: input.launch });
    return c.json({ ok: true, comment: { ...comment, messageId: comment.id, targetMessageId, range }, ...delivery }, 201, NO_STORE);
  }));
  app.post("/api/channels/:channelId/inline-comments/:commentId/replies", (c) => jsonErrors(c, async () => {
    const ctx = await resolveInlineCommentThreadRequest(c, parseChannelInlineCommentReplyRequest, "Invalid inline comment reply request (body is required)", input => ({ action: "reply", body: input.body }));
    if (!ctx.ok) return ctx.response;
    const { authUser, actor, channelId, input, rows, thread } = ctx;
    const committed = await commitChannelInlineMessage(c, { authUser, actor, channelId, body: input.body, ...thread.replyPlacement, ...(input.launch !== undefined ? { launch: input.launch } : {}), ...(input.wait !== undefined ? { wait: input.wait } : {}), ...(input.finalForExecutionId ? { finalForExecutionId: input.finalForExecutionId } : {}), commandPrefix: "inline-comment-reply", existingRows: rows });
    if (!committed.ok) return committed.response;
    return c.json({ ok: true, reply: { messageId: committed.messageId, sequence: committed.sequence, commentMessageId: thread.root.messageId, targetMessageId: thread.parsed.targetMessageId, body: input.body } }, 201, NO_STORE);
  }));
  app.patch("/api/channels/:channelId/inline-comments/:commentId", (c) => jsonErrors(c, async () => {
    const ctx = await resolveInlineCommentThreadRequest(c, parseChannelInlineCommentUpdateRequest, "Invalid inline comment status update", input => ({ action: input.status === "open" ? "reopen" : input.status === "resolved" ? "resolve" : "resolving" }));
    if (!ctx.ok) return ctx.response;
    const { authUser, actor, channelId, input, rows, thread } = ctx;
    let noteReply: { readonly messageId: string; readonly sequence: number } | undefined;
    if (input.note) {
      const committedNote = await commitChannelInlineMessage(c, { authUser, actor, channelId, body: input.note, ...thread.replyPlacement, ...(input.finalForExecutionId ? { finalForExecutionId: input.finalForExecutionId } : {}), commandPrefix: "inline-comment-note", existingRows: rows });
      if (!committedNote.ok) return committedNote.response;
      noteReply = { messageId: committedNote.messageId, sequence: committedNote.sequence };
    }
    const nextBody = withInlineCommentStatus(thread.root.body, input.status);
    if (nextBody !== thread.root.body) {
      const editResult = await editCommentRootBody(c, { channelId, messageId: thread.root.messageId, actor, commandId: productCommandId(c.req.raw, "inline-comment-status"), body: nextBody, baseBody: thread.root.body });
      if (!editResult.ok) return editResult.response;
      if (actor.run) recordChannelBlockAttention(c, actor.run, channelId, thread.root.messageId, "editing");
    }
    return c.json({ ok: true, comment: { messageId: thread.root.messageId, sequence: thread.root.sequence, targetMessageId: thread.parsed.targetMessageId, quote: thread.parsed.quote, status: input.status }, ...(noteReply ? { noteReply } : {}) }, 200, NO_STORE);
  }));

  app.post("/api/channels/:channelId/inline-comments/:commentId/crystallize", (c) => jsonErrors(c, async () => {
    const ctx = await resolveInlineCommentThreadRequest(c, parseChannelInlineCommentCrystallizeRequest, "Invalid inline comment crystallize request", input => ({ action: "crystallize", to: input.to }));
    if (!ctx.ok) return ctx.response;
    const { authUser, actor, channelId, input, rows, thread } = ctx;
    const targetSpec = classifyCrystallizeTarget(input.to);
    if (!targetSpec.ok) return c.json({ error: targetSpec.error, code: "invalid_request" }, 400);
    let peerResolver: string | null = null;
    if (targetSpec.mode === "auto_delegate") {
      const instances = await loadChannelResolverInstances(c.env, channelId, actor.principal);
      const targetRow = rows.find((row) => row.messageId === thread.parsed.targetMessageId);
      peerResolver = selectCommentResolverAgent({
        instances, threadMessages: [thread.root, ...thread.replies].map(inlineCommentAuthorLike),
        targetMessage: inlineCommentAuthorLike(targetRow), excludeInstanceId: authUser.agentRun?.instanceId ?? null,
      });
    }
    const plan = evaluateCrystallizePlan({
      currentStatus: thread.parsed.status, callerIsAgent: Boolean(authUser.agentRun), targetSpec,
      peerResolver, hasTargetChannel: true, explicitLaunch: input.launch,
    });
    if (!plan.ok) return c.json({ error: plan.error, code: plan.code }, plan.status);
    const previousBody = thread.root.body;
    const nextBody = withInlineCommentStatus(previousBody, "resolving");
    const editResult = await editCommentRootBody(c, {
      channelId, messageId: thread.root.messageId, actor,
      commandId: productCommandId(c.req.raw, "inline-comment-crystallize-status", thread.root.messageId), body: nextBody, baseBody: previousBody,
    });
    if (!editResult.ok) return editResult.response;
    const rollbackRootStatus = async () => {
      await editCommentRootBody(c, {
        channelId, messageId: thread.root.messageId, actor,
        commandId: `${productCommandId(c.req.raw, "inline-comment-crystallize-rollback", thread.root.messageId)}:${crypto.randomUUID()}`,
        body: previousBody, baseBody: nextBody,
      }).catch(() => undefined);
    };
    if (actor.run) recordChannelBlockAttention(c, actor.run, channelId, thread.root.messageId, "editing");
    const shSummary = shieldJson({
      messageId: thread.root.messageId, sequence: thread.root.sequence,
      targetMessageId: thread.parsed.targetMessageId, quote: thread.parsed.quote, status: "resolving",
    });
    if (!plan.decision.postsTriggerMessage) {
      let noteReply: { readonly messageId: string; readonly sequence: number } | undefined;
      if (input.note) {
        try {
          const committedNote = await commitChannelInlineMessage(c, {
            authUser, actor, channelId, body: input.note, ...thread.replyPlacement,
            ...(input.finalForExecutionId ? { finalForExecutionId: input.finalForExecutionId } : {}),
            commandPrefix: "inline-comment-crystallize-note", existingRows: rows,
          });
          if (!committedNote.ok) { await rollbackRootStatus(); return committedNote.response; }
          noteReply = { messageId: committedNote.messageId, sequence: committedNote.sequence };
        } catch (error) { await rollbackRootStatus(); throw error; }
      }
      const resp = unshieldValue(JSON.parse(mbt.shapeInlineCrystallizeResponse(false, shSummary.json, "", false, Boolean(noteReply), noteReply?.messageId ?? "", noteReply?.sequence ?? 0)), shSummary.shielded);
      return c.json(resp, 200, NO_STORE);
    }
    const committed = await commitCrystallizeTriggerMessage(c, {
      authUser, actor, channelId,
      body: formatChannelCommentResolveMessage({
        commentMessageId: thread.root.messageId, targetMessageId: thread.parsed.targetMessageId,
        quote: thread.parsed.quote, resolverAgentName: plan.resolverAgentName, ...(input.note ? { note: input.note } : {}),
      }),
      placement: thread.replyPlacement, effectiveLaunch: plan.effectiveLaunch, wait: input.wait,
      finalForExecutionId: input.finalForExecutionId, commandPrefix: "inline-comment-crystallize",
      existingRows: rows, onFailure: rollbackRootStatus,
    });
    if (!committed.ok) return committed.response;
    const resp = unshieldValue(JSON.parse(mbt.shapeInlineCrystallizeResponse(true, shSummary.json, plan.resolverAgentName ?? "", plan.effectiveLaunch, true, committed.messageId, committed.sequence)), shSummary.shielded);
    return c.json(resp, 200, NO_STORE);
  }));
}
