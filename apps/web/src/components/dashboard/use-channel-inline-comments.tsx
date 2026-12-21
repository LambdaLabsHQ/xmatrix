"use client";

import { useCallback, useMemo, useState, type Dispatch, type MouseEvent as ReactMouseEvent, type ReactNode, type SetStateAction } from "react";
import {
  channelVisibilityScope,
  formatChannelDocumentHash,
  parseChannelDocumentHash,
  WEB_PROXY_ROUTES,
  type ChannelAttachment,
  type ChannelDocumentCommentCreateRequest,
  type ChannelDocumentCommentUpdateRequest,
  type LiveChannel,
} from "@xmatrix/protocol";
import { appAddressOrigin } from "@/lib/app-address";
import { xmatrixApiRequest, xmatrixRawResponse } from "@/lib/query/api-client";
import { pinDocumentRange, pinSourceComment } from "../document/document-range";
import { readDocumentWindow } from "../document/use-document-transactions";
import { UserFacingProblem } from "@/lib/user-facing-error";
import { absoluteChannelDocumentUrl, effectiveChannelShareState } from "./channel-links";
import type { PlacedCommentCursor } from "./channel-attention-projection";
import { uploadDocumentAttachment } from "./workspace-shell-recovered";
import { resolveChannelAttachmentMedia } from "./message-attachment-media-loader";
import type { MessageAttachmentMediaStore } from "./message-attachment-media-store";
import {
  commentThreadMountKey,
  formatPromotedCommentOpeningMessage,
  type CommentDraftAnchor,
  type InlineCommentThread,
  type ReductionAnchorReference,
} from "./reduction-request";
import type { InlineCommentAnchorAlignment } from "./inline-comment-anchor-layout";
import { renderInlineCommentSlotItems, type CommentThreadLocalCursor } from "./reduction-request-card";
import { resolveBlockStreamProjection } from "./channel-block-stream-store";
import { useBlockStreamEntry } from "./use-channel-live";
import { useReportHumanWorkingCursor } from "./use-working-cursor";
import type { BlockAttachedCursorItem } from "./working-cursor-row";
import {
  attachmentSource,
  productMessageAttachmentMediaClient,
  relayV2AttachmentMediaIdentity,
  useStableCallback,
} from "./workspace-shell-helpers";
import { messageAttachmentBindings, type TimelineItem } from "./workspace-shell-message-model";
import { RichMessageContent } from "./workspace-shell-rich-message";

function uploadBindings(attachments?: readonly ChannelAttachment[]) {
  return attachments?.length ? { attachments: messageAttachmentBindings(attachments) } : {};
}

export function useChannelInlineComments(options: {
  readonly channel: LiveChannel | null;
  readonly refreshSourceComments: () => void;
  readonly refreshDocument?: () => Promise<void>;
  readonly token: string | null;
  readonly isJoined: boolean;
  readonly inPageMargin: boolean;
  readonly mediaStore: MessageAttachmentMediaStore;
  readonly activeReductionComposer: CommentDraftAnchor | null;
  readonly commentTarget?: TimelineItem;
  readonly setActiveReductionComposer: Dispatch<SetStateAction<CommentDraftAnchor | null>>;
  readonly threadById: ReadonlyMap<string, InlineCommentThread<TimelineItem>>;
  readonly threadsByTarget: ReadonlyMap<string, readonly InlineCommentThread<TimelineItem>[]>;
  readonly cursorsByThread?: ReadonlyMap<string, readonly PlacedCommentCursor[]>;
  readonly localCursor?: CommentThreadLocalCursor;
  readonly onCursorClick?: (cursor: BlockAttachedCursorItem, event: ReactMouseEvent<HTMLButtonElement>) => void;
  readonly onUnsentAction?: (message: TimelineItem, action: "retry" | "discard") => void;
  readonly onPromoteCommentToChannel?: (input: { readonly openingBody: string }) => Promise<{ readonly channelId: string; readonly open?: () => void } | null>;
  readonly onOpenInternalAppLink: (href: string) => boolean;
}) {
  const {
    channel,
    refreshDocument,
    refreshSourceComments,
    token,
    isJoined,
    inPageMargin,
    mediaStore,
    activeReductionComposer,
    setActiveReductionComposer,
    threadById,
    threadsByTarget,
    cursorsByThread,
    localCursor,
    onCursorClick,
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

  const [deliveryWarning, setDeliveryWarning] = useState<{ channelId: string; id: string }>();
  const canComment = Boolean(isJoined && !inPageMargin && token && channel?.id);
  const mutateComment = useCallback(async (
    thread: InlineCommentThread<TimelineItem>,
    payload: ChannelDocumentCommentUpdateRequest,
  ) => {
    if (!canComment || !channel?.id || !token || (thread.legacy && payload.action !== "delete")) {
      throw new UserFacingProblem("当前频道暂不支持更新此批注。");
    }
    const result = await xmatrixApiRequest<{ deliveryFailed?: boolean }>({
      url: WEB_PROXY_ROUTES.channel_document_comment(channel.id, thread.id),
      token, method: "POST", body: payload,
    });
    if (result.deliveryFailed) setDeliveryWarning({ channelId: channel.id, id: thread.id });
    if (thread.legacy) await refreshDocument?.();
    else refreshSourceComments();
  }, [canComment, channel?.id, token, refreshDocument, refreshSourceComments]);

  const deleteComment = useStableCallback(async (thread: InlineCommentThread<TimelineItem>) => {
    if (!thread.legacy) {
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
    await mutateComment(thread, { action: "reply", body, ...uploadBindings(attachments) });
  });

  const { commentTarget } = options;
  const entry = useBlockStreamEntry(commentTarget?.messageId);
  const commentBody = commentTarget
    ? resolveBlockStreamProjection(entry, commentTarget).persistedOverlayBody ?? commentTarget.body
    : undefined;
  const projectedDraft = useMemo(() => activeReductionComposer?.projectSelection && commentBody !== undefined
    ? activeReductionComposer.projectSelection(commentBody)
    : activeReductionComposer, [activeReductionComposer, commentBody]);

  const commitComposerDraft = useStableCallback(async (
    draft: CommentDraftAnchor, body: string, attachments?: readonly ChannelAttachment[],
  ) => {
    if (!canComment || !channel?.id || !token || activeReductionComposer !== draft) {
      throw new UserFacingProblem("当前频道暂不支持发送评论。");
    }
    const selected = draft.projectSelection && commentBody !== undefined ? draft.projectSelection(commentBody) : projectedDraft;
    if (!selected) throw new UserFacingProblem("选中的原文已变化，请重新选择。");
    const { documentRange: range, documentSources: sources } = selected;
    const { anchor, focus, quote } = range;
    let request: ChannelDocumentCommentCreateRequest | null;
    if (!sources && anchor.blockId === focus.blockId && anchor.blockId === draft.blockId) {
      // The Hub checks both local UTF-16 endpoints and the original Markdown
      // under the write lock. Do not re-search for a matching phrase on submit.
      request = quote ? {
        startBlockId: anchor.blockId, startCharOffset: anchor.charOffset,
        endBlockId: focus.blockId, endCharOffset: focus.charOffset, quote, body,
      } : null;
    } else {
      const view = await readDocumentWindow(channel.id, token, anchor.blockId, focus.blockId);
      const pinned = sources ? null : pinDocumentRange(view, range);
      request = sources ? pinSourceComment(view, sources, body) : pinned ? { range: pinned, quote, body } : null;
    }
    if (!request) throw new UserFacingProblem("选中的原文已变化，请重新选择。");
    const result = await xmatrixApiRequest<{ deliveryFailed?: boolean; comment?: { id: string } }>({
      url: WEB_PROXY_ROUTES.channel_document_comments(channel.id), method: "POST", token,
      body: { ...request, ...uploadBindings(attachments) },
    });
    if (result.deliveryFailed && result.comment?.id) setDeliveryWarning({ channelId: channel.id, id: result.comment.id });
    setActiveReductionComposer(current => current === draft ? null : current);
    refreshSourceComments();
  });

  const uploadCommentAttachment = useStableCallback(async (file: File) => {
    if (!canComment || !channel || !token) return null;
    const scope = channelVisibilityScope({ channelId: channel.id, spaceId: channel.spaceId, mode: channel.mode });
    // The comment transaction binds this upload. A documentChannelId here
    // would grant the entire Flow a media reference before access checks.
    return uploadDocumentAttachment(scope, token, file);
  });

  const resolveCommentAttachment = useStableCallback(async (
    messageId: string,
    attachment: ChannelAttachment,
    commentId?: string,
  ): Promise<ChannelAttachment | null> => {
    if (commentId) {
      if (!channel?.id || !token || !threadById.has(commentId)) return null;
      try {
        const response = await xmatrixRawResponse(
          WEB_PROXY_ROUTES.channel_document_comment_attachment(channel.id, commentId, attachment.id),
          { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
        );
        if (!response.ok) return null;
        const blob = await response.blob();
        if (!mediaStore.active || mediaStore.released) return null;
        const url = URL.createObjectURL(blob);
        mediaStore.objectUrls.add(url);
        return { ...attachment, url, localMediaBlob: blob } as ChannelAttachment;
      } catch {
        return null;
      }
    }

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

  const promoteThreadToChannel = useStableCallback(async (thread: InlineCommentThread<TimelineItem>) => {
    if (thread.sourceSpans || !channel?.id || !onPromoteCommentToChannel) return;
    const share = effectiveChannelShareState(channel);
    const sourceMessageUrl = share.publicId
      ? absoluteChannelDocumentUrl(channel, [], { kind: "block", blockId: thread.blockId })
      : channel.spaceId
        ? `${appAddressOrigin()}/app/${channel.spaceId}/channels/${channel.id}${formatChannelDocumentHash({ kind: "block", blockId: thread.blockId })}`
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
    if (created?.channelId) {
      await mutateComment(thread, { action: "reply", body: `已拆出至独立频道：channel:${created.channelId}` })
        .catch(() => undefined);
    }
    created?.open?.();
  });

  const openReductionAnchorsByTarget = useMemo(() => {
    const map = new Map<string, readonly ReductionAnchorReference[]>();
    const targetIds = new Set<string>(threadsByTarget.keys());
    if (activeReductionComposer) targetIds.add(activeReductionComposer.blockId);
    for (const targetId of targetIds) {
      const rowCommentThreads = threadsByTarget.get(targetId);
      const draftAnchorForRow = canComment && activeReductionComposer?.blockId === targetId
        ? { commentMessageId: "__draft__", stableKey: "__draft__", quote: projectedDraft?.quote ?? "", range: projectedDraft?.range }
        : null;
      if (rowCommentThreads?.length || draftAnchorForRow) {
        map.set(targetId, [
          ...(rowCommentThreads ?? []).map((thread) => ({
            commentMessageId: thread.id,
            stableKey: commentThreadMountKey(thread.root) || thread.id,
            detached: thread.parsed.detached,
            exactRange: thread.parsed.exactRange,
            quote: thread.parsed.quote,
            range: thread.parsed.range,
            ...(thread.root.author ? { author: thread.root.author } : {}),
          })),
          ...(draftAnchorForRow ? [draftAnchorForRow] : []),
        ]);
      }
    }
    return map;
  }, [activeReductionComposer, projectedDraft, canComment, threadsByTarget]);

  const resolveRowCommentState = useCallback((
    messageId: string | undefined,
    _rowCommentThreads: readonly InlineCommentThread<TimelineItem>[] | undefined,
  ): {
    readonly openReductionAnchors: readonly ReductionAnchorReference[] | undefined;
  } => ({
    openReductionAnchors: messageId ? openReductionAnchorsByTarget.get(messageId) : undefined,
  }), [openReductionAnchorsByTarget]);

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
      deliveryWarningId: deliveryWarning?.channelId === channel?.id ? deliveryWarning?.id : undefined,
      dismissDeliveryWarning: () => setDeliveryWarning(undefined),
      threadById,
      cursorsByThread,
      localCursor,
      onCursorClick,
      onCommentPresenceChange: !inPageMargin ? handleCommentPresenceChange : undefined,
      canEdit: canComment,
      renderBody: (markdown) => <RichMessageContent body={markdown} onOpenInternalAppLink={openCommentLink} />,
      onUploadImage: uploadCommentAttachment,
      resolveAttachment: resolveCommentAttachment,
      onCancelComposer: () => setActiveReductionComposer(null),
      onCommitComposerDraft: commitComposerDraft,
      onReplyToThread: commitCommentReply,
      onInitiateResolveThread: thread => mutateComment(thread, { action: "crystallize" }),
      onDeleteThread: token && channel?.id ? deleteComment : undefined,
      onDismissThread: thread => mutateComment(thread, { action: "resolve" }),
      onPromoteThreadToChannel: onPromoteCommentToChannel ? promoteThreadToChannel : undefined,
      onUnsentAction,
      canReply: canComment,
    }), [
    activeReductionComposer,
    deliveryWarning,
    openCommentLink,
    commitCommentReply,
    commitComposerDraft,
    canComment,
    uploadCommentAttachment,
    cursorsByThread,
    handleCommentPresenceChange,
    inPageMargin,
    deleteComment,
    channel?.id,
    token,
    localCursor,
    mutateComment,
    onCursorClick,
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
