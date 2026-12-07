"use client";

import { useCallback, useMemo, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { channelPresenceInstances, type ChannelAttachment, type LiveChannel } from "@xmatrix/protocol";
import { UserFacingProblem } from "@/lib/user-facing-error";
import { buildInlineBlockCommitInput, type DocumentComposeContextValue } from "./document-block-controls";
import type { MessageAttachmentMediaStore } from "./message-attachment-media-store";
import {
  formatPromotedCommentOpeningMessage,
  initiateChannelCommentResolve,
  parseReductionRequestBlock,
  placementForReductionRequest,
  type CommentDraftAnchor,
  type InlineCommentThread,
} from "./reduction-request";
import { renderInlineCommentSlotItems } from "./reduction-request-card";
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
  readonly messageById: ReadonlyMap<string, TimelineItem>;
  readonly threadById: ReadonlyMap<string, InlineCommentThread<TimelineItem>>;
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
    messageById,
    threadById,
    onEdit,
    onUnsentAction,
    onPromoteCommentToChannel,
    onOpenInternalAppLink,
  } = options;

  const commentMarkdownComponents = useMemo(
    () => createMessageMarkdownComponents(onOpenInternalAppLink),
    [onOpenInternalAppLink],
  );

  const commitCommentMessage = useStableCallback(async (
    anchor: TimelineItem,
    body: string,
    attachments?: readonly ChannelAttachment[],
    clientMessageId?: string,
  ): Promise<string | null> => {
    const placement = placementForReductionRequest(anchor);
    if (!placement || !composeContext?.commitInlineBlock) {
      throw new UserFacingProblem("当前频道暂不支持发送评论。");
    }
    return (await composeContext.commitInlineBlock(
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
    )) ?? null;
  });

  const commitComposerDraft = useStableCallback(async (
    anchor: TimelineItem,
    formattedBody: string,
    attachments?: readonly ChannelAttachment[],
  ) => {
    const clientMessageId = allocateCommentClientMessageId();
    setActiveReductionComposer((current) =>
      current && current.targetMessageId === anchor.messageId
        ? { ...current, pendingClientMessageId: clientMessageId }
        : current,
    );
    try {
      const committedId = await commitCommentMessage(anchor, formattedBody, attachments, clientMessageId);
      setActiveReductionComposer((current) => {
        if (current?.pendingClientMessageId !== clientMessageId) return current;
        return committedId
          ? null
          : { targetMessageId: current.targetMessageId, quote: current.quote, range: current.range };
      });
    } catch (error) {
      setActiveReductionComposer((current) =>
        current?.pendingClientMessageId === clientMessageId
          ? { targetMessageId: current.targetMessageId, quote: current.quote, range: current.range }
          : current,
      );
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
        ? async (root, replyBody) => { await commitCommentMessage(root, replyBody); }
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
      await commitCommentMessage(
        thread.root,
        `已拆出至独立频道：channel:${created.channelId}`,
      ).catch(() => undefined);
    }
    created?.open?.();
  });

  const renderInlineCommentSlot = useCallback((commentIds: readonly string[]): ReactNode =>
    renderInlineCommentSlotItems({
      commentIds,
      activeComposer: activeReductionComposer,
      getMessageById: (id) => messageById.get(id),
      threadById,
      canEdit: Boolean(isJoined && !inPageMargin),
      renderBody: (markdown) => <RichMessageContent body={markdown} components={commentMarkdownComponents} />,
      onUploadImage: composeContext?.uploadInlineImage,
      resolveAttachmentUrl: resolveCommentAttachmentUrl,
      onCancelComposer: () => setActiveReductionComposer(null),
      onCommitComposerDraft: commitComposerDraft,
      onCommitComment: async (anchor, body, attachments) => {
        await commitCommentMessage(anchor, body, attachments);
      },
      onInitiateResolveThread: initiateCommentResolve,
      onDismissThread: (root, nextBody) => onEdit(root, nextBody, { notifyAgents: false, baseBody: root.body }),
      onPromoteThreadToChannel: onPromoteCommentToChannel ? promoteThreadToChannel : undefined,
      onUnsentAction,
      canReply: Boolean(composeContext?.commitInlineBlock),
    }), [
    activeReductionComposer,
    commentMarkdownComponents,
    commitCommentMessage,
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
    setActiveReductionComposer,
    threadById,
  ]);

  return {
    initiateFallbackCommentResolve,
    renderInlineCommentSlot,
  };
}
