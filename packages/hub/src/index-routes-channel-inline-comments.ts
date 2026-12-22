import type { Hono } from "hono";
import {
  classifyCrystallizeTarget,
  formatChannelCommentResolveMessage,
  messagePublicationEvidence,
  parseChannelInlineCommentCreateRequest,
  parseChannelInlineCommentCrystallizeRequest,
  parseChannelInlineCommentReplyRequest,
  parseChannelInlineCommentUpdateRequest,
  selectCommentResolverAgent,
  summonMentions,
  withInlineCommentStatus,
  type ChannelDocumentCommentUpdateRequest,
  type InstanceRecord,
} from "@xmatrix/protocol";
import { agentInstanceRequiredMessage, channelPeerInstances } from "./agent-launch-context";
import { messageMutationActor } from "./agent-run-channel-delegation";
import type { AuthUser } from "./auth";
import { createFlowDocumentComment, readAuthorizedDocumentComment } from "./channel-document-comments-store";
import { projectHistoryPayloadWindow, readSelectionHistory } from "./channel-document-window";
import {
  deriveInlineCommentMessageId,
  evaluateCrystallizePlan,
  findIdempotentInlineMessageReplay,
  inlineCommentAuthorLike,
  resolveInlineCommentTarget,
  resolveInlineCommentThread,
  type ChannelInlineCommentMessageRow,
} from "./channel-inline-comments";
import { publishDocumentCommentsChanged } from "./channel-live-judgment";
import {
  appendChannelMessage,
  channelMessageCommand,
  channelMessageHistory,
  channelMessageResult,
  committedLiveRouting,
  committedWorkTarget,
  scheduleChannelLiveDelivery,
} from "./channel-messages";
import { loadChannelResolverInstances, notifyDocumentCommentAgents, updateDocumentThread } from "./document-comment-delivery";
import { DocumentTransactionHttpError } from "./document-transactions";
import { readStoredProfile } from "./human-profile-store";
import { actorUserId, productCommandId } from "./index-shared";
import { productMessageSenderPresentation } from "./message-sender-presentation";
import { crossChannelReplyOrigin } from "./product-cross-channel-reply";
import { dispatchProductMessagePostCommit, productMessageControlFinishesBeforeResponse } from "./product-message-post-commit";
import { containsRawSayMarker } from "./raw-say-marker";
import { relayRuntimeCellsForOwners } from "./relay-authority-locator";
import {
  hubRouter,
  plainObject,
  PRIVATE_NO_STORE,
  waitUntilSafe,
  type ChannelMutationActor,
  type HubContext,
} from "./route-helpers";
import { recordChannelBlockAttention } from "./runtime-transport/agent-attention";
import { agentMessagePresentationForLiveBinding, loadLiveAgentPresenceFromRuntime } from "./runtime-transport/agent-presence-snapshot";
import { getChannel } from "./space-reads";
import type { Env } from "./types";

export { loadChannelResolverInstances };

const MAX_INLINE_COMMENT_WINDOW = 200;
const CANONICAL_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

interface InlineOptions {
  finalForExecutionId?: string;
  wait?: boolean;
  launch?: boolean;
  note?: string;
  body?: string;
}

function fail(c: HubContext, error: string, status: 400 | 403 | 409, code?: string) {
  return { ok: false as const, response: c.json({ error, ...(code ? { code } : {}) }, status) };
}

function commentSummaryOf(
  thread: { root: { messageId: string; sequence?: number }; parsed: { targetMessageId: string; quote: string } },
  status: "open" | "resolving" | "resolved",
) {
  return {
    messageId: thread.root.messageId, sequence: thread.root.sequence,
    targetMessageId: thread.parsed.targetMessageId, quote: thread.parsed.quote, status,
  };
}

async function resolveAgentSenderPresentation(
  c: HubContext,
  principal: NonNullable<AuthUser["agentRun"]>,
  agentInstanceId: string,
  channelId: string,
) {
  const binding = { agentId: principal.agentId, runId: principal.runId, instanceId: agentInstanceId, channelId };
  const ownerCells = relayRuntimeCellsForOwners(c.env, [principal.ownerUserId]);
  const liveAgentSessions = [];
  for (const batch of await Promise.all(ownerCells.map((cell) => loadLiveAgentPresenceFromRuntime(cell, c.req.url, binding)))) {
    liveAgentSessions.push(...batch);
  }
  return agentMessagePresentationForLiveBinding(liveAgentSessions, binding) ?? {
    identityId: principal.agentId,
    kind: "agent",
    agentId: principal.agentId,
    label: principal.agentName,
    name: principal.agentName,
    agentName: principal.agentName,
    email: "",
    userId: principal.ownerUserId,
    instanceId: agentInstanceId,
  };
}

export async function commitChannelInlineMessage(
  c: HubContext,
  input: {
    readonly authUser: AuthUser;
    readonly actor: ChannelMutationActor;
    readonly channelId: string;
    readonly body: string;
    readonly underMessageId?: string;
    readonly afterMessageId?: string;
    readonly launch?: boolean;
    readonly wait?: boolean;
    readonly finalForExecutionId?: string;
    readonly commandPrefix: string;
    readonly existingRows?: readonly ChannelInlineCommentMessageRow[];
  },
): Promise<{ readonly ok: true; readonly messageId: string; readonly sequence: number } | { readonly ok: false; readonly response: Response }> {
  const { authUser, actor, channelId, body, underMessageId, afterMessageId } = input;
  const principal = authUser.agentRun;
  const launch = input.launch === true;
  if (principal && containsRawSayMarker(body)) {
    return fail(c, "Refusing raw ⟦say⟧ reply markers in inline comment body.", 400, "raw_say_marker_in_message_body");
  }
  const unaddressed = launch ? [] : summonMentions(body);
  if (unaddressed.length > 0) {
    const channel = await getChannel(c.env, { channelId, principal: actor.principal, purpose: "send-refusal" })
      .then((result) => result.channel as { instanceRecords?: InstanceRecord[] })
      .catch(() => null);
    const peers = channelPeerInstances(channel?.instanceRecords, principal?.instanceId ?? undefined);
    return fail(c, agentInstanceRequiredMessage(unaddressed, peers), 400, "agent_instance_required");
  }
  if (input.finalForExecutionId !== undefined) {
    if (!principal) return fail(c, "Final reply requires an authenticated Agent Run", 403);
    if (!CANONICAL_UUID_RE.test(input.finalForExecutionId)) {
      return fail(c, "Final reply requires a canonical execution UUID", 400);
    }
  }
  const agentInstanceId = principal?.instanceId;
  if (principal && !agentInstanceId) return fail(c, "Agent message requires its exact live Instance identity", 403);

  const callerKey = c.req.raw.headers.get("x-xmatrix-idempotency-key")?.trim();
  const deterministicMessageId = callerKey
    ? await deriveInlineCommentMessageId({ channelId, commandPrefix: input.commandPrefix, idempotencyKey: callerKey })
    : null;
  if (deterministicMessageId && input.existingRows) {
    const replay = findIdempotentInlineMessageReplay(input.existingRows, deterministicMessageId, body);
    if (replay?.kind === "conflict") return fail(c, "Command id was reused", 409, "idempotency_conflict");
    if (replay?.kind === "match") return { ok: true, messageId: replay.messageId, sequence: replay.sequence };
  }

  const messageId = deterministicMessageId ?? crypto.randomUUID();
  const senderProfile = principal ? null : await readStoredProfile(c.env, authUser.id);
  const senderName = senderProfile?.name || authUser.name || authUser.email || authUser.id;
  const senderSnapshot = principal
    ? await resolveAgentSenderPresentation(c, principal, agentInstanceId!, channelId)
    : {
        identityId: `user:${authUser.id}`, kind: "user", userId: authUser.id, label: senderName, name: senderName,
        email: authUser.email, avatarUrl: senderProfile ? senderProfile.image ?? undefined : authUser.avatarUrl,
      };
  const result = await channelMessageResult(() =>
    appendChannelMessage(c.env, channelId, {
      commandId: productCommandId(c.req.raw, input.commandPrefix, messageId),
      messageId, channelId, body, principal: actor.principal, senderSnapshot,
      ...(afterMessageId ? { afterMessageId, residual: { afterMessageId } } : {}),
      ...(underMessageId ? { underMessageId } : {}),
      ...(input.finalForExecutionId ? { finalReplyExecutionId: input.finalForExecutionId } : {}),
      ...(input.wait === true ? { awaitsResponse: true } : {}),
      ...(launch ? { launch: true } : {}),
      ...(principal ? { agentRunProof: { runId: principal.runId, executionKey: principal.executionKey, instanceId: agentInstanceId! } } : {}),
    }),
  );
  if (!result.ok) return result;

  const committed = result.payload;
  const committedSnapshot = plainObject(committed.senderSnapshot);
  const committedSender = committedSnapshot
    ? productMessageSenderPresentation(committedSnapshot, actor.principal.kind, actor.principal.id)
    : undefined;
  const fallbackSender = {
    identityId: principal?.agentId || `user:${authUser.id}`,
    kind: principal ? "agent" : "user",
    label: principal?.agentName || senderName,
    userId: actorUserId(authUser),
    email: authUser.email,
  };
  const sequence = Number(committed.sequence);
  const schedule = (task: Promise<unknown>) => waitUntilSafe(c, task);

  scheduleChannelLiveDelivery(c.env, schedule, channelId, {
    channelId, messageId, sequence, body, clientMessageId: messageId,
    from: committedSender || fallbackSender, sentAt: committed.committedAt,
    ...(typeof committed.position === "string" ? { position: committed.position } : {}),
    ...(typeof committed.parentMessageId === "string" ? { parentMessageId: committed.parentMessageId } : {}),
    ...(afterMessageId ? { afterMessageId } : {}),
    ...messagePublicationEvidence(committed),
  }, committedLiveRouting(committed));

  const replyOrigin = crossChannelReplyOrigin(committed.replyOrigin);
  const workTarget = committedWorkTarget(committed);
  const postCommit = dispatchProductMessagePostCommit({
    env: c.env, channelId, messageId, body, actorUserId: actorUserId(authUser),
    senderKind: actor.principal.kind, senderId: actor.principal.id,
    committedAt: new Date().toISOString(), scheduleBackground: schedule, sequence,
    ...(agentInstanceId ? { senderInstanceId: agentInstanceId } : {}),
    ...(principal?.runId ? { senderRunId: principal.runId } : {}),
    ...(replyOrigin ? { replyOrigin } : {}),
    ...(workTarget ? { workTarget } : {}),
    ...(input.finalForExecutionId ? { isFinalReply: true } : {}),
  });
  if (productMessageControlFinishesBeforeResponse(body)) await postCommit;
  else schedule(postCommit);

  if (principal) recordChannelBlockAttention(c, principal, channelId, messageId, "writing");
  return { ok: true, messageId, sequence };
}

async function resolveInlineCommentRequest<T>(
  c: HubContext,
  authUser: AuthUser,
  parseBody: (raw: unknown) => T | undefined,
  invalidMessage: string,
) {
  const channelId = c.req.param("channelId") ?? "";
  const rawText = await c.req.text();
  let rawJson: unknown = undefined;
  if (rawText.trim().length > 0) {
    try { rawJson = JSON.parse(rawText); }
    catch { return fail(c, invalidMessage, 400, "invalid_request"); }
  }
  const input = parseBody(rawJson);
  if (!input) return fail(c, invalidMessage, 400, "invalid_request");
  const actor = await messageMutationActor(c.env, authUser, channelId);
  if (actor instanceof Response) return { ok: false as const, response: actor };
  return { ok: true as const, authUser, actor, channelId, input };
}

function inlineCommand(c: HubContext, actor: ChannelMutationActor, input: InlineOptions) {
  if (input.finalForExecutionId && (!actor.run || !CANONICAL_UUID_RE.test(input.finalForExecutionId))) {
    throw new DocumentTransactionHttpError("invalid_final_reply", 403, "Final reply requires an authenticated Run execution");
  }
  if (actor.run && containsRawSayMarker(input.body ?? input.note ?? "")) {
    throw new DocumentTransactionHttpError("invalid_request", 400, "Raw reply markers cannot be embedded in comments");
  }
  return {
    key: productCommandId(c.req.raw, "inline-comment"),
    input: [c.req.method, c.req.path, input],
    finalForExecutionId: input.finalForExecutionId,
    wait: input.wait,
  };
}

async function inlineWindow(env: Env, channelId: string, actor: ChannelMutationActor, first?: string, last?: string) {
  const history = await readSelectionHistory(env, {
    channelId, principal: actor.principal, limit: MAX_INLINE_COMMENT_WINDOW, order: "position",
    ...(first ? { documentEndpoints: [first, last ?? first] as const } : {}),
  });
  return projectHistoryPayloadWindow(channelId, history);
}

async function resolveInlineCommentThreadRequest<T extends InlineOptions>(
  c: HubContext,
  authUser: AuthUser,
  parseBody: (raw: unknown) => T | undefined,
  invalidMessage: string,
  action: (input: T) => ChannelDocumentCommentUpdateRequest,
) {
  const ctx = await resolveInlineCommentRequest(c, authUser, parseBody, invalidMessage);
  if (!ctx.ok) return ctx;
  const { channelId, actor, input } = ctx;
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
    const { comment } = result;
    const reply = comment.replies.find((entry) => entry.id === comment.replyId);
    const reference = reply
      ? { messageId: reply.id, commentMessageId: comment.id, targetMessageId: comment.startBlockId, body: reply.body }
      : undefined;
    return {
      ok: false as const,
      response: c.json({
        ok: true, ...result, comment: { ...comment, messageId: comment.id, targetMessageId: comment.startBlockId },
        ...(update.action === "reply" ? { reply: reference } : { noteReply: reference }),
        ...(update.action === "crystallize" ? { mode: update.to === "self" ? "self" : "delegated", resolver: update.to } : {}),
      }, update.action === "reply" ? 201 : 200, PRIVATE_NO_STORE),
    };
  }
  const history = await channelMessageResult(() =>
    channelMessageHistory(c.env, { channelId, principal: actor.principal, order: "position", limit: MAX_INLINE_COMMENT_WINDOW }),
  );
  if (!history.ok) return history;
  const rows = Array.isArray(history.payload.messages)
    ? [...(history.payload.messages as ChannelInlineCommentMessageRow[])] : [];
  const thread = resolveInlineCommentThread(rows, commentId);
  if (!thread.ok) return { ok: false as const, response: c.json({ error: thread.error, code: thread.code }, thread.status) };
  return { ...ctx, thread, rows };
}

export async function commitCrystallizeTriggerMessage(
  c: HubContext,
  input: {
    readonly authUser: AuthUser;
    readonly actor: ChannelMutationActor;
    readonly channelId: string;
    readonly body: string;
    readonly placement?: { readonly underMessageId?: string; readonly afterMessageId?: string };
    readonly effectiveLaunch: boolean;
    readonly wait?: boolean;
    readonly finalForExecutionId?: string;
    readonly commandPrefix: string;
    readonly existingRows?: readonly ChannelInlineCommentMessageRow[];
    readonly onFailure?: () => Promise<void>;
  },
) {
  const scopedFinal = input.finalForExecutionId && input.channelId === input.authUser.agentRun?.channelId
    ? input.finalForExecutionId : undefined;
  try {
    const committed = await commitChannelInlineMessage(c, {
      authUser: input.authUser, actor: input.actor, channelId: input.channelId, body: input.body,
      ...input.placement,
      ...(input.effectiveLaunch ? { launch: true } : {}),
      ...(input.wait !== undefined ? { wait: input.wait } : {}),
      ...(scopedFinal ? { finalForExecutionId: scopedFinal } : {}),
      commandPrefix: input.commandPrefix,
      ...(input.existingRows ? { existingRows: input.existingRows } : {}),
    });
    if (!committed.ok && input.onFailure) await input.onFailure();
    return committed;
  } catch (error) {
    if (input.onFailure) await input.onFailure();
    throw error;
  }
}

function editCommentRootBody(
  c: HubContext,
  channelId: string,
  messageId: string,
  actor: ChannelMutationActor,
  commandId: string,
  body: string,
  baseBody: string,
) {
  return channelMessageResult(() =>
    channelMessageCommand(c.env, channelId, "edit-message", {
      commandId, messageId, channelId, body, baseBody, principal: actor.principal,
      actorSnapshot: { ...actor.from, ...(actor.run?.instanceId ? { instanceId: actor.run.instanceId } : {}) },
    }),
  );
}

export function registerChannelInlineCommentRoutes(app: Hono<{ Bindings: Env }>): void {
  const r = hubRouter(app, { headers: PRIVATE_NO_STORE });
  type ThreadCtx<T extends InlineOptions> = Extract<Awaited<ReturnType<typeof resolveInlineCommentThreadRequest<T>>>, { ok: true }>;

  const threadRoute = <T extends InlineOptions>(
    method: "post" | "patch",
    path: string,
    parseBody: (raw: unknown) => T | undefined,
    invalidMessage: string,
    action: (input: T) => ChannelDocumentCommentUpdateRequest,
    handler: (c: HubContext, ctx: ThreadCtx<T>) => Promise<unknown>,
    status: 200 | 201 = 200,
  ) => r[method](path, { auth: "any", status }, async ({ c, user }) => {
    const ctx = await resolveInlineCommentThreadRequest(c, user, parseBody, invalidMessage, action);
    return ctx.ok ? handler(c, ctx) : ctx.response;
  });

  r.post("/api/channels/:channelId/inline-comments", { auth: "any", status: 201 }, async ({ c, user }) => {
    const ctx = await resolveInlineCommentRequest(
      c, user, parseChannelInlineCommentCreateRequest, "Invalid inline comment request (quote and body are required)",
    );
    if (!ctx.ok) return ctx.response;
    const { authUser, actor, channelId, input } = ctx;
    const window = await inlineWindow(c.env, channelId, actor, input.targetMessageId);
    const rows = window.chunks.map((chunk) => ({ messageId: chunk.chunkId, body: chunk.body, sequence: chunk.sequence }));
    const target = resolveInlineCommentTarget(rows, {
      ...(input.targetMessageId ? { targetMessageId: input.targetMessageId } : {}),
      quote: input.quote,
      ...(input.contextBefore ? { contextBefore: input.contextBefore } : {}),
      ...(input.contextAfter ? { contextAfter: input.contextAfter } : {}),
    });
    if (!target.ok) {
      return c.json(
        { error: target.error, code: target.code, ...(target.matchCount !== undefined ? { matchCount: target.matchCount } : {}) },
        target.status,
      );
    }
    const { range, targetMessageId } = target;
    const body = rows.find((row) => row.messageId === targetMessageId)!.body;
    const comment = await createFlowDocumentComment(c.env, {
      channelId, actor, window, anchorBlockId: targetMessageId, command: inlineCommand(c, actor, input),
      payload: {
        charStart: range.start, charEnd: range.end, quote: body.slice(range.start, range.end),
        body: input.body, authorLabel: String(actor.from.label || actor.principal.id), authorKind: actor.principal.kind,
        status: "open", createdAt: new Date().toISOString(), replies: [],
      },
    });
    if (!comment.reused) await publishDocumentCommentsChanged(c.env, channelId);
    const delivery = comment.reused ? {} : await notifyDocumentCommentAgents(c.env, {
      channelId, actor, authUser, window, comment, body: input.body, launch: input.launch,
    });
    return { ok: true, comment: { ...comment, messageId: comment.id, targetMessageId, range }, ...delivery };
  });

  threadRoute(
    "post", "/api/channels/:channelId/inline-comments/:commentId/replies",
    parseChannelInlineCommentReplyRequest, "Invalid inline comment reply request (body is required)",
    (input) => ({ action: "reply", body: input.body }),
    async (c, { authUser, actor, channelId, input, rows, thread }) => {
      const committed = await commitChannelInlineMessage(c, {
        authUser, actor, channelId, body: input.body, ...thread.replyPlacement,
        ...(input.launch !== undefined ? { launch: input.launch } : {}),
        ...(input.wait !== undefined ? { wait: input.wait } : {}),
        ...(input.finalForExecutionId ? { finalForExecutionId: input.finalForExecutionId } : {}),
        commandPrefix: "inline-comment-reply", existingRows: rows,
      });
      if (!committed.ok) return committed.response;
      return {
        ok: true,
        reply: {
          messageId: committed.messageId, sequence: committed.sequence,
          commentMessageId: thread.root.messageId, targetMessageId: thread.parsed.targetMessageId, body: input.body,
        },
      };
    },
    201,
  );

  const commitNoteReply = async (
    c: HubContext,
    ctx: ThreadCtx<InlineOptions>,
    commandPrefix: string,
    onFailure?: () => Promise<void>,
  ): Promise<{ ok: true; noteReply?: { messageId: string; sequence: number } } | { ok: false; response: Response }> => {
    if (!ctx.input.note) return { ok: true };
    const committed = onFailure
      ? await commitCrystallizeTriggerMessage(c, {
          authUser: ctx.authUser, actor: ctx.actor, channelId: ctx.channelId, body: ctx.input.note,
          placement: ctx.thread.replyPlacement, effectiveLaunch: false,
          finalForExecutionId: ctx.input.finalForExecutionId, commandPrefix, existingRows: ctx.rows, onFailure,
        })
      : await commitChannelInlineMessage(c, {
          authUser: ctx.authUser, actor: ctx.actor, channelId: ctx.channelId, body: ctx.input.note,
          ...ctx.thread.replyPlacement,
          ...(ctx.input.finalForExecutionId ? { finalForExecutionId: ctx.input.finalForExecutionId } : {}),
          commandPrefix, existingRows: ctx.rows,
        });
    return committed.ok
      ? { ok: true, noteReply: { messageId: committed.messageId, sequence: committed.sequence } }
      : committed;
  };

  threadRoute(
    "patch", "/api/channels/:channelId/inline-comments/:commentId",
    parseChannelInlineCommentUpdateRequest, "Invalid inline comment status update",
    (input) => ({ action: input.status === "open" ? "reopen" : input.status === "resolved" ? "resolve" : "resolving" }),
    async (c, ctx) => {
      const { actor, channelId, input, thread } = ctx;
      const note = await commitNoteReply(c, ctx, "inline-comment-note");
      if (!note.ok) return note.response;
      const nextBody = withInlineCommentStatus(thread.root.body, input.status);
      if (nextBody !== thread.root.body) {
        const editResult = await editCommentRootBody(
          c, channelId, thread.root.messageId, actor,
          productCommandId(c.req.raw, "inline-comment-status"), nextBody, thread.root.body,
        );
        if (!editResult.ok) return editResult.response;
        if (actor.run) recordChannelBlockAttention(c, actor.run, channelId, thread.root.messageId, "editing");
      }
      return { ok: true, comment: commentSummaryOf(thread, input.status), ...(note.noteReply ? { noteReply: note.noteReply } : {}) };
    },
  );

  threadRoute(
    "post", "/api/channels/:channelId/inline-comments/:commentId/crystallize",
    parseChannelInlineCommentCrystallizeRequest, "Invalid inline comment crystallize request",
    (input) => ({ action: "crystallize", to: input.to }),
    async (c, ctx) => {
      const { authUser, actor, channelId, input, rows, thread } = ctx;
      const targetSpec = classifyCrystallizeTarget(input.to);
      if (!targetSpec.ok) return c.json({ error: targetSpec.error, code: "invalid_request" }, 400);

      let peerResolver: string | null = null;
      if (targetSpec.mode === "auto_delegate") {
        const instances = await loadChannelResolverInstances(c.env, channelId, actor.principal);
        const targetRow = rows.find((row) => row.messageId === thread.parsed.targetMessageId);
        peerResolver = selectCommentResolverAgent({
          instances,
          threadMessages: [thread.root, ...thread.replies].map(inlineCommentAuthorLike),
          targetMessage: inlineCommentAuthorLike(targetRow),
          excludeInstanceId: authUser.agentRun?.instanceId ?? null,
        });
      }
      const plan = evaluateCrystallizePlan({
        currentStatus: thread.parsed.status, callerIsAgent: Boolean(authUser.agentRun), targetSpec,
        peerResolver, hasTargetChannel: true, explicitLaunch: input.launch,
      });
      if (!plan.ok) return c.json({ error: plan.error, code: plan.code }, plan.status);

      const previousBody = thread.root.body;
      const nextBody = withInlineCommentStatus(previousBody, "resolving");
      const rootId = thread.root.messageId;
      const editResult = await editCommentRootBody(
        c, channelId, rootId, actor,
        productCommandId(c.req.raw, "inline-comment-crystallize-status", rootId), nextBody, previousBody,
      );
      if (!editResult.ok) return editResult.response;
      const rollbackRootStatus = async () => {
        await editCommentRootBody(
          c, channelId, rootId, actor,
          `${productCommandId(c.req.raw, "inline-comment-crystallize-rollback", rootId)}:${crypto.randomUUID()}`,
          previousBody, nextBody,
        ).catch(() => undefined);
      };
      if (actor.run) recordChannelBlockAttention(c, actor.run, channelId, rootId, "editing");

      const comment = commentSummaryOf(thread, "resolving");
      if (!plan.decision.postsTriggerMessage) {
        const note = await commitNoteReply(c, ctx, "inline-comment-crystallize-note", rollbackRootStatus);
        if (!note.ok) return note.response;
        return { ok: true, mode: "self", comment, ...(note.noteReply ? { noteReply: note.noteReply } : {}) };
      }

      const committed = await commitCrystallizeTriggerMessage(c, {
        authUser, actor, channelId,
        body: formatChannelCommentResolveMessage({
          commentMessageId: rootId, targetMessageId: thread.parsed.targetMessageId,
          quote: thread.parsed.quote, resolverAgentName: plan.resolverAgentName, ...(input.note ? { note: input.note } : {}),
        }),
        placement: thread.replyPlacement, effectiveLaunch: plan.effectiveLaunch, wait: input.wait,
        finalForExecutionId: input.finalForExecutionId, commandPrefix: "inline-comment-crystallize",
        existingRows: rows, onFailure: rollbackRootStatus,
      });
      if (!committed.ok) return committed.response;
      return {
        ok: true, mode: "delegated", resolver: plan.resolverAgentName ?? "auto", launch: plan.effectiveLaunch, comment,
        triggerMessage: { messageId: committed.messageId, sequence: committed.sequence },
      };
    },
  );
}
