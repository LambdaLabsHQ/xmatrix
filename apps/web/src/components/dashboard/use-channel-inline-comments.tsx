"use client";

import { useCallback, useEffect, useMemo, useRef, type Dispatch, type MouseEvent as ReactMouseEvent, type ReactNode, type SetStateAction } from "react";
import { commentComposerHandoffDecision } from "@xmatrix/core-mbt";
import {
  channelPresenceInstances,
  formatChannelDocumentHash,
  parseChannelDocumentHash,
  WEB_PROXY_ROUTES,
  type ChannelAttachment,
  type ChannelDocumentCommentUpdateRequest,
  type LiveChannel,
} from "@xmatrix/protocol";
import { appAddressOrigin } from "@/lib/app-address";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { pinDocumentRange, pinSourceComment } from "../document/document-range";
import { readDocumentWindow } from "../document/use-document-transactions";
import { UserFacingProblem } from "@/lib/user-facing-error";
import { absoluteChannelDocumentUrl, effectiveChannelShareState } from "./channel-links";
import type { PlacedCommentCursor } from "./channel-attention-projection";
import { buildInlineBlockCommitInput, type DocumentComposeContextValue } from "./document-block-controls";
import { resolveChannelAttachmentMedia } from "./message-attachment-media-loader";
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
import type { InlineCommentAnchorAlignment } from "./inline-comment-anchor-layout";
import { renderInlineCommentSlotItems, type CommentThreadLocalCursor } from "./reduction-request-card";
import { useReportHumanWorkingCursor } from "./use-working-cursor";
import type { BlockAttachedCursorItem } from "./working-cursor-row";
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
  readonly refreshSourceComments: () => void;
  readonly refreshDocument?: () => Promise<void>;
  readonly token: string | null;
  readonly isJoined: boolean;
  readonly inPageMargin: boolean;
  readonly mediaStore: MessageAttachmentMediaStore;
  readonly composeContext: DocumentComposeContextValue | null;
  readonly activeReductionComposer: CommentDraftAnchor | null;
  readonly setActiveReductionComposer: Dispatch<SetStateAction<CommentDraftAnchor | null>>;
  readonly messageById: ReadonlyMap<string, TimelineItem>;
  readonly threadById: ReadonlyMap<string, InlineCommentThread<TimelineItem>>;
  readonly threadsByTarget: ReadonlyMap<string, readonly InlineCommentThread<TimelineItem>[]>;
  readonly cursorsByThread?: ReadonlyMap<string, readonly PlacedCommentCursor[]>;
  readonly localCursor?: CommentThreadLocalCursor;
  readonly onCursorClick?: (cursor: BlockAttachedCursorItem, event: ReactMouseEvent<HTMLButtonElement>) => void;
  readonly onEdit: (
    message: TimelineItem,
    nextBody: string,
    opts?: { readonly baseBody?: string },
  ) => void | Promise<unknown>;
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
    threadsByTarget,
    cursorsByThread,
    localCursor,
    onCursorClick,
    onEdit,
    onUnsentAction,
    onPromoteCommentToChannel,
    onOpenInternalAppLink,
  } = options;

  const reportHumanCursor = useReportHumanWorkingCursor();
  const handleCommentPresenceChange = useCallback(
    (blockId: string, verb: "reading" | "writing" | "idle") => {
      if (!blockId) return;
      if (verb === "idle") {
        reportHumanCursor({ verb: "idle", blockId });
        return;
      }
      reportHumanCursor({ blockId, verb, object: "评论" });
    },
    [reportHumanCursor],
  );

  // Keep the originating compose context when a comment action resumes after an await.
  async function commitCommentPlacement(
    placement: { readonly anchorId: string; readonly placement: "under" | "after" } | null,
    body: string,
    attachments?: readonly ChannelAttachment[],
    clientMessageId?: string,
  ): Promise<string | null> {
    if (!placement || !composeContext?.commitInlineBlock) {
      throw new UserFacingProblem("当前频道暂不支持发送评论。");
    }
    const committedId = await composeContext.commitInlineBlock(
      buildInlineBlockCommitInput(
        body,
        attachments && attachments.length > 0 ? { attachments } : {},
        {
          ...(channel?.id ? { channelId: channel.id } : {}),
          ...(placement.placement === "under"
            ? { underMessageId: placement.anchorId }
            : { afterMessageId: placement.anchorId }),
          ...(clientMessageId ? { clientMessageId } : {}),
        },
      ),
    );
    return typeof committedId === "string" && committedId.trim() ? committedId.trim() : null;
  }

  const commitCommentMessage = useStableCallback(async (
    anchor: TimelineItem,
    body: string,
    attachments?: readonly ChannelAttachment[],
    clientMessageId?: string,
  ): Promise<string | null> => {
    return await commitCommentPlacement(placementForReductionRequest(anchor), body, attachments, clientMessageId);
  });

  const mutateComment = useStableCallback(async (
    thread: InlineCommentThread<TimelineItem>,
    payload: ChannelDocumentCommentUpdateRequest,
  ) => {
    if (!channel?.id || !token) {
      throw new UserFacingProblem("当前频道暂不支持更新此批注。");
    }
    await xmatrixApiRequest({
      url: WEB_PROXY_ROUTES.channel_document_comment(channel.id, thread.id),
      token,
      method: "POST",
      body: payload,
    });
    if (thread.sourceSpans) options.refreshSourceComments();
    else await options.refreshDocument?.();
  });

  const deleteComment = useStableCallback(async (thread: InlineCommentThread<TimelineItem>) => {
    if (thread.source === "annotation") {
      if (!thread.annotationVersion) throw new UserFacingProblem("请刷新后再删除评论。");
      return mutateComment(thread, { action: "delete", source: "annotation", version: thread.annotationVersion });
    }
    const entries = [thread.root, ...thread.replies].map(item => {
      if (!item.messageId || item.writing || item.sendStatus) {
        throw new UserFacingProblem("请等待评论发送完成后再删除。");
      }
      return { id: item.messageId, version: item.entityVersion ?? 1 };
    });
    await mutateComment(thread, { action: "delete", source: "message", entries });
  });

  const commitCommentReply = useStableCallback(async (
    thread: InlineCommentThread<TimelineItem>,
    body: string,
    attachments?: readonly ChannelAttachment[],
  ) => {
    if (thread.source === "annotation") {
      if (attachments?.length) throw new UserFacingProblem("跨段批注需要纯文本。");
      await mutateComment(thread, { action: "reply", body });
      return;
    }
    await commitCommentPlacement(placementForCommentReply(thread), body, attachments);
  });

  const commitComposerDraft = useStableCallback(async (
    anchor: TimelineItem,
    formattedBody: string,
    attachments?: readonly ChannelAttachment[],
  ) => {
    if (activeReductionComposer?.documentRange) {
      const range = activeReductionComposer.documentRange;
      const body = parseReductionRequestBlock(formattedBody)?.content;
      if (!body || !token || !channel?.id || attachments?.length) {
        throw new UserFacingProblem("跨段批注需要纯文本。");
      }
      const view = await readDocumentWindow(channel.id, token, range.anchor.blockId, range.focus.blockId);
      const sources = activeReductionComposer.documentSources;
      const pinned = sources ? null : pinDocumentRange(view, range);
      const request = sources ? pinSourceComment(view, sources, body) : pinned ? { range: pinned, quote: range.quote, body } : null;
      if (!request) throw new UserFacingProblem("选中的原文已变化，请重新选择。");
      await xmatrixApiRequest({
        url: WEB_PROXY_ROUTES.channel_document_comments(channel.id), method: "POST", token, body: request,
      });
      setActiveReductionComposer(current => current?.documentRange === range ? null : current);
      if (sources) options.refreshSourceComments();
      else void options.refreshDocument?.();
      return;
    }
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

  const resolveCommentAttachment = useStableCallback(async (
    messageId: string,
    attachment: ChannelAttachment,
  ): Promise<ChannelAttachment | null> => {
    const identity = relayV2AttachmentMediaIdentity(attachment);
    if (identity) {
      try {
        return await resolveChannelAttachmentMedia(
          {
            client: productMessageAttachmentMediaClient,
            mediaStore,
            token,
            channelId: channel?.id,
            messageId,
            onUpdate: () => undefined,
          },
          attachment,
        );
      } catch {
        return null;
      }
    }
    if (attachmentSource(attachment)) return attachment;
    if (!token || !channel?.id) return null;
    try {
      const result = await productMessageAttachmentMediaClient.loadMessageAttachment(
        token,
        { channelId: channel.id, messageId, attachmentId: attachment.id },
      );
      if (!mediaStore.active || mediaStore.released) return null;
      const objectUrl = URL.createObjectURL(result.body);
      mediaStore.objectUrls.add(objectUrl);
      return {
        ...attachment,
        ...result.attachment,
        url: objectUrl,
        localMediaBlob: result.body,
      } as ChannelAttachment;
    } catch {
      return null;
    }
  });

  const initiateCommentResolve = useStableCallback(async (thread: InlineCommentThread<TimelineItem>) => {
    if (thread.source === "annotation") {
      await mutateComment(thread, { action: "resolve" });
      return;
    }
    await initiateChannelCommentResolve({
      thread,
      instances: channel ? channelPresenceInstances(channel.presence) : [],
      targetMessage: messageById.get(thread.targetMessageId),
      editRoot: (root, nextBody, baseBody) =>
        Promise.resolve(onEdit(root, nextBody, { baseBody: baseBody ?? root.body })).then(() => undefined),
      postReply: composeContext?.commitInlineBlock
        ? (placement, replyBody) => commitCommentPlacement(placement, replyBody)
        : undefined,
    });
  });

  const promoteThreadToChannel = useStableCallback(async (thread: InlineCommentThread<TimelineItem>) => {
    if (thread.sourceSpans || !channel?.id || !onPromoteCommentToChannel) return;
    const share = effectiveChannelShareState(channel);
    const sourceMessageUrl = share.publicId
      ? absoluteChannelDocumentUrl(channel, [], { kind: "block", blockId: thread.targetMessageId })
      : channel.spaceId
        ? `${appAddressOrigin()}/app/${channel.spaceId}/channels/${channel.id}${formatChannelDocumentHash({ kind: "block", blockId: thread.targetMessageId })}`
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
      await commitCommentPlacement(
        placementForCommentReply(thread),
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

  const openReductionAnchorsByTarget = useMemo(() => {
    const map = new Map<string, readonly ReductionAnchorReference[]>();
    const targetIds = new Set<string>(threadsByTarget.keys());
    if (activeReductionComposer) targetIds.add(activeReductionComposer.targetMessageId);
    for (const targetId of targetIds) {
      const rowCommentThreads = threadsByTarget.get(targetId);
      const rowHandoff = commentComposerHandoffDecision({
        hasActiveComposer: Boolean(activeReductionComposer),
        composerMatchesRow: Boolean(activeReductionComposer && targetId === activeReductionComposer.targetMessageId),
        hasPendingClientId: Boolean(activeReductionComposer?.pendingClientMessageId),
        optimisticThreadPresent: activeComposerSettledByThread,
        canEdit: Boolean(isJoined && !inPageMargin),
        canReply: Boolean(composeContext?.commitInlineBlock),
        hasServerMessageId: true,
      });
      const draftAnchorForRow = rowHandoff.showDraftComposer && activeReductionComposer
        ? { commentMessageId: "__draft__", stableKey: "__draft__", quote: activeReductionComposer.quote, range: activeReductionComposer.range }
        : null;
      if (rowCommentThreads?.length || draftAnchorForRow) {
        map.set(targetId, [
          ...(rowCommentThreads ?? []).map((thread) => ({
            commentMessageId: thread.id,
            stableKey: commentThreadMountKey(thread.root) || thread.id,
            quote: thread.quote,
            range: thread.parsed.range,
            ...(thread.root.author ? { author: thread.root.author } : {}),
          })),
          ...(draftAnchorForRow ? [draftAnchorForRow] : []),
        ]);
      }
    }
    return map;
  }, [activeComposerSettledByThread, activeReductionComposer, composeContext?.commitInlineBlock, inPageMargin, isJoined, threadsByTarget]);

  const resolveRowCommentState = useCallback((
    messageId: string | undefined,
    _rowCommentThreads: readonly InlineCommentThread<TimelineItem>[] | undefined,
  ): {
    readonly openReductionAnchors: readonly ReductionAnchorReference[] | undefined;
  } => ({
    openReductionAnchors: messageId ? openReductionAnchorsByTarget.get(messageId) : undefined,
  }), [openReductionAnchorsByTarget]);

  const messageByIdRef = useRef(messageById);
  messageByIdRef.current = messageById;

  const openCommentLink = useMemo(() => {
    if (!onOpenInternalAppLink) return undefined;
    if (!inPageMargin || !channel?.id) return onOpenInternalAppLink;
    const channelPrefix = `/channels/${encodeURIComponent(channel.id)}`;
    return (href: string) =>
      onOpenInternalAppLink(href.startsWith("#") && parseChannelDocumentHash(href) !== null ? `${channelPrefix}${href}` : href);
  }, [channel?.id, inPageMargin, onOpenInternalAppLink]);

  const renderInlineCommentSlot = useCallback((
    commentIds: readonly string[],
    anchorAlignments?: ReadonlyMap<string, InlineCommentAnchorAlignment>,
  ): ReactNode =>
    renderInlineCommentSlotItems({
      commentIds,
      anchorAlignments,
      activeComposer: activeReductionComposer,
      getMessageById: (id) => messageByIdRef.current.get(id),
      threadById,
      cursorsByThread,
      localCursor,
      onCursorClick,
      onCommentPresenceChange: !inPageMargin ? handleCommentPresenceChange : undefined,
      canEdit: Boolean(isJoined && !inPageMargin),
      renderBody: (markdown) => <RichMessageContent body={markdown} onOpenInternalAppLink={openCommentLink} />,
      onUploadImage: composeContext?.uploadInlineImage,
      resolveAttachment: resolveCommentAttachment,
      onCancelComposer: () => setActiveReductionComposer(null),
      onCommitComposerDraft: commitComposerDraft,
      onReplyToThread: commitCommentReply,
      onInitiateResolveThread: initiateCommentResolve,
      onDeleteThread: token && channel?.id ? deleteComment : undefined,
      onDismissThread: (root, nextBody) => {
        const thread = root.messageId ? threadById.get(root.messageId) : undefined;
        if (thread?.source === "annotation") {
          return mutateComment(thread, { action: "resolve" });
        }
        return Promise.resolve(onEdit(root, nextBody, { baseBody: root.body })).then(() => undefined);
      },
      onPromoteThreadToChannel: onPromoteCommentToChannel ? promoteThreadToChannel : undefined,
      onUnsentAction,
      canReply: Boolean(composeContext?.commitInlineBlock),
    }), [
    activeReductionComposer,
    openCommentLink,
    commitCommentReply,
    commitComposerDraft,
    composeContext?.commitInlineBlock,
    composeContext?.uploadInlineImage,
    cursorsByThread,
    handleCommentPresenceChange,
    inPageMargin,
    initiateCommentResolve,
    deleteComment,
    channel?.id,
    token,
    isJoined,
    localCursor,
    mutateComment,
    onCursorClick,
    onEdit,
    onPromoteCommentToChannel,
    onUnsentAction,
    promoteThreadToChannel,
    resolveCommentAttachment,
    setActiveReductionComposer,
    threadById,
  ]);

  return {
    resolveRowCommentState,
    renderInlineCommentSlot,
  };
}
