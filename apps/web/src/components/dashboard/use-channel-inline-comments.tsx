"use client";

import { useCallback, useMemo, type ReactNode } from "react";
import { channelPresenceInstances, type ChannelAttachment, type LiveChannel } from "@xmatrix/protocol";
import { UserFacingProblem } from "@/lib/user-facing-error";
import { buildInlineBlockCommitInput, type DocumentComposeContextValue } from "./document-block-controls";
import type { MessageAttachmentMediaStore } from "./message-attachment-media-store";
import {
  initiateChannelCommentResolve,
  parseReductionRequestBlock,
  placementForReductionRequest,
  type InlineCommentThread,
} from "./reduction-request";
import { renderInlineCommentSlotItems } from "./reduction-request-card";
import type { SelectedPassageAnchor } from "./reduction-request-selection";
import { createMessageMarkdownComponents } from "./workspace-shell-formatters";
import {
  attachmentSource,
  productMessageAttachmentMediaClient,
  relayV2AttachmentMediaIdentity,
  useStableCallback,
} from "./workspace-shell-helpers";
import type { TimelineItem } from "./workspace-shell-message-model";
import { RichMessageContent } from "./workspace-shell-rich-message";

export function useChannelInlineComments(options: {
  readonly channel: LiveChannel | null;
  readonly token: string | null;
  readonly isJoined: boolean;
  readonly inPageMargin: boolean;
  readonly mediaStore: MessageAttachmentMediaStore;
  readonly composeContext: DocumentComposeContextValue | null;
  readonly activeReductionComposer: SelectedPassageAnchor | null;
  readonly setActiveReductionComposer: (next: SelectedPassageAnchor | null) => void;
  readonly messageById: ReadonlyMap<string, TimelineItem>;
  readonly threadById: ReadonlyMap<string, InlineCommentThread<TimelineItem>>;
  readonly onEdit: (
    message: TimelineItem,
    nextBody: string,
    opts?: { readonly notifyAgents?: boolean; readonly baseBody?: string },
  ) => void | Promise<void>;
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
  ) => {
    const placement = placementForReductionRequest(anchor);
    if (!placement || !composeContext?.commitInlineBlock) {
      throw new UserFacingProblem("当前频道暂不支持发送评论。");
    }
    await composeContext.commitInlineBlock(
      buildInlineBlockCommitInput(
        body,
        attachments && attachments.length > 0 ? { attachments } : {},
        (
          placement.placement === "under"
            ? { underMessageId: placement.anchorId }
            : { afterMessageId: placement.anchorId }
        ),
      ),
    );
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
      postReply: composeContext?.commitInlineBlock ? commitCommentMessage : undefined,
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
      onCommitComment: commitCommentMessage,
      onInitiateResolveThread: initiateCommentResolve,
      onDismissThread: (root, nextBody) => onEdit(root, nextBody, { notifyAgents: false, baseBody: root.body }),
      canReply: Boolean(composeContext?.commitInlineBlock),
    }), [
    activeReductionComposer,
    commentMarkdownComponents,
    commitCommentMessage,
    composeContext?.commitInlineBlock,
    composeContext?.uploadInlineImage,
    inPageMargin,
    initiateCommentResolve,
    isJoined,
    messageById,
    onEdit,
    resolveCommentAttachmentUrl,
    setActiveReductionComposer,
    threadById,
  ]);

  return {
    initiateFallbackCommentResolve,
    renderInlineCommentSlot,
  };
}
