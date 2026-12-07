"use client";

import { useCallback, useEffect, useMemo, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { commentComposerHandoffDecision } from "@xmatrix/core-mbt";
import { channelPresenceInstances, type ChannelAttachment, type LiveChannel } from "@xmatrix/protocol";
import { UserFacingProblem } from "@/lib/user-facing-error";
import { buildInlineBlockCommitInput, type DocumentComposeContextValue } from "./document-block-controls";
import type { MessageAttachmentMediaStore } from "./message-attachment-media-store";
import {
  commentThreadMountKey,
  formatPromotedCommentOpeningMessage,
  initiateChannelCommentResolve,
  parseReductionRequestBlock,
  placementForCommentReply,
  placementForReductionRequest,
  type CommentDraftAnchor,
  type InlineCommentThread,
  type ReductionAnchorReference,
} from "./reduction-request";
import { renderAnchoredCommentCard, renderInlineCommentPinItems } from "./reduction-request-card";
import { createMessageMarkdownComponents } from "./workspace-shell-formatters";
import {
  attachmentSource,
  productMessageAttachmentMediaClient,
  relayV2AttachmentMediaIdentity,
  useStableCallback,
} from "./workspace-shell-helpers";
import type { TimelineItem } from "./workspace-shell-message-model";
import { RichMessageContent } from "./workspace-shell-rich-message";

function allocateCommentClientMessageId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `comment-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function useChannelInlineComments(options: {
  readonly channel: LiveChannel | null;
  readonly token: string | null;
  readonly isJoined: boolean;
  readonly inPageMargin: boolean;
  readonly mediaStore: MessageAttachmentMediaStore;
  readonly composeContext: DocumentComposeContextValue | null;
  readonly activeReductionComposer: CommentDraftAnchor | null;
  readonly setActiveReductionComposer: Dispatch<SetStateAction<CommentDraftAnchor | null>>;
  readonly activeCommentId: string | null;
  readonly setActiveCommentId: (next: string | null | ((prev: string | null) => string | null)) => void;
  readonly messageById: ReadonlyMap<string, TimelineItem>;
  readonly threadById: ReadonlyMap<string, InlineCommentThread<TimelineItem>>;
  readonly threadsByTarget: ReadonlyMap<string, readonly InlineCommentThread<TimelineItem>[]>;
  readonly onEdit: (
    message: TimelineItem,
    nextBody: string,
    opts?: { readonly notifyAgents?: boolean; readonly baseBody?: string },
  ) => void | Promise<void>;
  readonly onUnsentAction?: (message: TimelineItem, action: "retry" | "discard") => void;
  readonly onPromoteCommentToChannel?: (input: { readonly openingBody: string }) => Promise<{ readonly channelId: string; readonly open?: () => void } | null>;
  readonly onOpenInternalAppLink: (href: string) => boolean;
}) {
  const {
    channel,
    token,
    isJoined,
    inPageMargin,
    mediaStore,
    composeContext,
    activeReductionComposer,
    setActiveReductionComposer,
    activeCommentId,
    setActiveCommentId,
    messageById,
    threadById,
    threadsByTarget,
    onEdit,
    onUnsentAction,
    onPromoteCommentToChannel,
    onOpenInternalAppLink,
  } = options;

  const commentMarkdownComponents = useMemo(
    () => createMessageMarkdownComponents(onOpenInternalAppLink),
    [onOpenInternalAppLink],
  );

  const commitCommentPlacement = useStableCallback(async (
    placement: { readonly anchorId: string; readonly placement: "under" | "after" } | null,
    body: string,
    attachments?: readonly ChannelAttachment[],
    clientMessageId?: string,
  ): Promise<string | null> => {
    if (!placement || !composeContext?.commitInlineBlock) {
      throw new UserFacingProblem("当前频道暂不支持发送评论。");
    }
    const committedId = await composeContext.commitInlineBlock(
      buildInlineBlockCommitInput(
        body,
        attachments && attachments.length > 0 ? { attachments } : {},
        {
          ...(placement.placement === "under"
            ? { underMessageId: placement.anchorId }
            : { afterMessageId: placement.anchorId }),
          ...(clientMessageId ? { clientMessageId } : {}),
        },
      ),
    );
    return typeof committedId === "string" && committedId.trim() ? committedId.trim() : null;
  });

  const commitCommentMessage = useStableCallback(async (
    anchor: TimelineItem,
    body: string,
    attachments?: readonly ChannelAttachment[],
    clientMessageId?: string,
  ): Promise<string | null> => {
    return await commitCommentPlacement(placementForReductionRequest(anchor), body, attachments, clientMessageId);
  });

  const commitCommentReply = useStableCallback(async (
    thread: InlineCommentThread<TimelineItem>,
    body: string,
    attachments?: readonly ChannelAttachment[],
  ) => {
    await commitCommentPlacement(placementForCommentReply(thread), body, attachments);
  });

  const commitComposerDraft = useStableCallback(async (
    anchor: TimelineItem,
    formattedBody: string,
    attachments?: readonly ChannelAttachment[],
  ) => {
    const clientMessageId = allocateCommentClientMessageId();
    const optimisticKey = `client:${clientMessageId}`;
    setActiveReductionComposer((current) =>
      current && current.targetMessageId === anchor.messageId
        ? { ...current, pendingClientMessageId: clientMessageId }
        : current,
    );
    setActiveCommentId(optimisticKey);
    try {
      const committedId = await commitCommentMessage(anchor, formattedBody, attachments, clientMessageId);
      setActiveReductionComposer((current) => {
        if (current?.pendingClientMessageId !== clientMessageId) return current;
        return committedId
          ? null
          : { targetMessageId: current.targetMessageId, quote: current.quote, range: current.range };
      });
      if (committedId) {
        setActiveCommentId((current) => (current === optimisticKey ? committedId : current));
      }
    } catch (error) {
      setActiveReductionComposer((current) =>
        current?.pendingClientMessageId === clientMessageId
          ? { targetMessageId: current.targetMessageId, quote: current.quote, range: current.range }
          : current,
      );
      setActiveCommentId((current) => (current === optimisticKey ? null : current));
      throw error;
    }
  });

  const resolveCommentAttachmentUrl = useStableCallback(async (
    messageId: string,
    attachment: ChannelAttachment,
  ): Promise<string | null> => {
    const identity = relayV2AttachmentMediaIdentity(attachment);
    if (identity) {
      const cached = mediaStore.resolved.get(identity);
      const cachedUrl = cached ? attachmentSource(cached) : null;
      if (cachedUrl) return cachedUrl;
    }
    if (!token || !channel?.id) return null;
    try {
      const result = await productMessageAttachmentMediaClient.loadMessageAttachment(
        token,
        { channelId: channel.id, messageId, attachmentId: attachment.id },
      );
      if (!mediaStore.active || mediaStore.released) return null;
      const objectUrl = URL.createObjectURL(result.body);
      if (identity) {
        mediaStore.resolved.set(identity, { ...attachment, url: objectUrl });
        mediaStore.objectUrls.add(objectUrl);
      }
      return objectUrl;
    } catch {
      return null;
    }
  });

  const initiateCommentResolve = useStableCallback(async (thread: InlineCommentThread<TimelineItem>) => {
    await initiateChannelCommentResolve({
      thread,
      instances: channel ? channelPresenceInstances(channel.presence) : [],
      targetMessage: messageById.get(thread.targetMessageId),
      editRoot: (root, nextBody, notifyAgents) => onEdit(root, nextBody, { notifyAgents, baseBody: root.body }),
      postReply: composeContext?.commitInlineBlock
        ? async (placement, replyBody) => { await commitCommentPlacement(placement, replyBody); }
        : undefined,
    });
  });

  const initiateFallbackCommentResolve = useStableCallback(async (message: TimelineItem) => {
    const id = message.messageId;
    if (!id) return;
    const parsed = parseReductionRequestBlock(message.body);
    const thread = threadById.get(id)
      ?? (parsed ? { id, targetMessageId: parsed.targetMessageId, quote: parsed.quote, parsed, root: message, replies: [] } : null);
    if (thread) await initiateCommentResolve(thread);
  });

  const promoteThreadToChannel = useStableCallback(async (thread: InlineCommentThread<TimelineItem>) => {
    if (!channel?.id || !onPromoteCommentToChannel) return;
    const origin = typeof window !== "undefined" ? window.location.origin : "https://xmatrix.sh";
    const sourceMessageUrl = channel.spaceId
      ? `${origin}/app/${channel.spaceId}/channels/${channel.id}#message:${thread.targetMessageId}`
      : undefined;
    const openingBody = formatPromotedCommentOpeningMessage({
      quote: thread.quote,
      sourceChannelId: channel.id,
      sourceChannelName: channel.name,
      sourceMessageUrl,
      entries: [
        { author: thread.root.author, body: thread.parsed.content },
        ...thread.replies.map((reply) => ({ author: reply.author, body: reply.body })),
      ],
    });
    const created = await onPromoteCommentToChannel({ openingBody });
    if (created?.channelId && composeContext?.commitInlineBlock) {
      await commitCommentReply(
        thread,
        `已拆出至独立频道：channel:${created.channelId}`,
      ).catch(() => undefined);
    }
    created?.open?.();
  });

  const activeComposerSettledByThread = useMemo(() => {
    const pendingId = activeReductionComposer?.pendingClientMessageId;
    if (!pendingId || !activeReductionComposer) return false;
    const threads = threadsByTarget.get(activeReductionComposer.targetMessageId);
    if (!threads) return false;
    const optimisticPresent = threads.some(
      (thread) => thread.root.clientMessageId === pendingId || thread.root.id === `client:${pendingId}`,
    );
    return commentComposerHandoffDecision({
      hasActiveComposer: true,
      composerMatchesRow: true,
      hasPendingClientId: true,
      optimisticThreadPresent: optimisticPresent,
      canEdit: true,
      canReply: true,
      hasServerMessageId: false,
    }).clearComposerState;
  }, [activeReductionComposer, threadsByTarget]);
  useEffect(() => {
    if (activeComposerSettledByThread) setActiveReductionComposer(null);
  }, [activeComposerSettledByThread, setActiveReductionComposer]);

  const resolveRowCommentState = useCallback((
    messageId: string | undefined,
    rowCommentThreads: readonly InlineCommentThread<TimelineItem>[] | undefined,
  ): {
    readonly openReductionAnchors: readonly ReductionAnchorReference[] | undefined;
    readonly activeAnchoredCommentId: string | null;
  } => {
    const rowHandoff = commentComposerHandoffDecision({
      hasActiveComposer: Boolean(activeReductionComposer),
      composerMatchesRow: Boolean(activeReductionComposer && messageId === activeReductionComposer.targetMessageId),
      hasPendingClientId: Boolean(activeReductionComposer?.pendingClientMessageId),
      optimisticThreadPresent: activeComposerSettledByThread,
      canEdit: Boolean(isJoined && !inPageMargin),
      canReply: Boolean(composeContext?.commitInlineBlock),
      hasServerMessageId: true,
    });
    const draftAnchorForRow = rowHandoff.showDraftComposer && activeReductionComposer
      ? { commentMessageId: "__draft__", stableKey: "__draft__", quote: activeReductionComposer.quote, range: activeReductionComposer.range }
      : null;
    const openReductionAnchors: readonly ReductionAnchorReference[] | undefined =
      rowCommentThreads?.length || draftAnchorForRow
        ? [
            ...(rowCommentThreads ?? []).map((thread) => ({
              commentMessageId: thread.id,
              stableKey: commentThreadMountKey(thread.root) || thread.id,
              quote: thread.quote,
              range: thread.parsed.range,
              ...(thread.root.author ? { author: thread.root.author } : {}),
            })),
            ...(draftAnchorForRow ? [draftAnchorForRow] : []),
          ]
        : undefined;
    const activeAnchoredCommentId = draftAnchorForRow
      ? "__draft__"
      : (activeCommentId
          ? (rowCommentThreads?.find(
              (t) => t.id === activeCommentId || commentThreadMountKey(t.root) === activeCommentId,
            )?.id ?? null)
          : null);
    return { openReductionAnchors, activeAnchoredCommentId };
  }, [activeCommentId, activeComposerSettledByThread, activeReductionComposer, composeContext?.commitInlineBlock, inPageMargin, isJoined]);

  const toggleCommentPopover = useStableCallback((commentId: string) => {
    const thread = threadById.get(commentId);
    const mountKey = thread ? commentThreadMountKey(thread.root) : undefined;
    setActiveCommentId((prev) =>
      prev === commentId || (mountKey && prev === mountKey) ? null : commentId,
    );
  });

  const renderInlineCommentSlot = useCallback((commentIds: readonly string[]): ReactNode =>
    renderInlineCommentPinItems({
      commentIds,
      activeCommentId,
      threadById,
      onToggleComment: toggleCommentPopover,
    }), [activeCommentId, threadById, toggleCommentPopover]);

  const renderAnchoredComment = useCallback((commentId: string | null): ReactNode =>
    renderAnchoredCommentCard({
      activeCommentId: commentId,
      activeComposer: activeReductionComposer,
      getMessageById: (id) => messageById.get(id),
      threadById,
      canEdit: Boolean(isJoined && !inPageMargin),
      renderBody: (markdown) => <RichMessageContent body={markdown} components={commentMarkdownComponents} />,
      onUploadImage: composeContext?.uploadInlineImage,
      resolveAttachmentUrl: resolveCommentAttachmentUrl,
      onCancelComposer: () => setActiveReductionComposer(null),
      onCloseThread: () => setActiveCommentId(null),
      onCommitComposerDraft: commitComposerDraft,
      onReplyToThread: commitCommentReply,
      onInitiateResolveThread: initiateCommentResolve,
      onDismissThread: (root, nextBody) => onEdit(root, nextBody, { notifyAgents: false, baseBody: root.body }),
      onPromoteThreadToChannel: onPromoteCommentToChannel ? promoteThreadToChannel : undefined,
      onUnsentAction,
      canReply: Boolean(composeContext?.commitInlineBlock),
    }), [
    activeReductionComposer,
    commentMarkdownComponents,
    commitCommentReply,
    commitComposerDraft,
    composeContext?.commitInlineBlock,
    composeContext?.uploadInlineImage,
    inPageMargin,
    initiateCommentResolve,
    isJoined,
    messageById,
    onEdit,
    onPromoteCommentToChannel,
    onUnsentAction,
    promoteThreadToChannel,
    resolveCommentAttachmentUrl,
    setActiveCommentId,
    setActiveReductionComposer,
    threadById,
  ]);

  return {
    initiateFallbackCommentResolve,
    resolveRowCommentState,
    renderInlineCommentSlot,
    renderAnchoredComment,
    toggleCommentPopover,
  };
}
