"use client";

import { useCallback, useEffect, useMemo, useState, type Dispatch, type MouseEvent as ReactMouseEvent, type ReactNode, type SetStateAction } from "react";
import {
  channelVisibilityScope, formatChannelDocumentHash, parseChannelDocumentHash, WEB_PROXY_ROUTES,
  type ChannelAttachment, type ChannelDocumentCommentCreateRequest, type ChannelDocumentCommentUpdateRequest,
  type ChannelDocumentCommentView, type LiveChannel,
} from "@xmatrix/protocol";
import { appAddressOrigin } from "@/lib/app-address";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { xmatrixApiRequest, xmatrixRawResponse } from "@/lib/query/api-client";
import { hasLandedPendingCommentThread, type PendingCommentDraftSubmission } from "../document/document-comments";
import { pinSourceComment } from "../document/document-range";
import { readDocumentWindow } from "../document/use-document-transactions";
import { useViewerCommentFace } from "@/components/ui/comment-thread-primitives";
import { UserFacingProblem } from "@/lib/user-facing-error";
import { absoluteChannelDocumentUrl, effectiveChannelShareState } from "./channel-links";
import type { PlacedCommentCursor } from "./channel-attention-projection";
import { uploadDocumentAttachment } from "./workspace-shell-recovered";
import { resolveChannelAttachmentMedia } from "./message-attachment-media-loader";
import type { MessageAttachmentMediaStore } from "./message-attachment-media-store";
import {
  commentThreadMountKey, formatPromotedCommentOpeningMessage,
  type CommentDraftAnchor, type InlineCommentThread, type ReductionAnchorReference,
} from "./reduction-request";
import type { InlineCommentAnchorAlignment } from "./inline-comment-anchor-layout";
import { renderInlineCommentSlotItems, type CommentThreadLocalCursor } from "./reduction-request-card";
import { resolveBlockStreamProjection } from "./channel-block-stream-store";
import { useBlockStreamEntry } from "./use-channel-live";
import { useReportHumanWorkingCursor } from "./use-working-cursor";
import type { BlockAttachedCursorItem } from "./working-cursor-row";
import { attachmentSource, productMessageAttachmentMediaClient, relayV2AttachmentMediaIdentity, useStableCallback } from "./workspace-shell-helpers";
import { messageAttachmentBindings, type TimelineItem } from "./workspace-shell-message-model";
import { RichMessageContent } from "./workspace-shell-rich-message";

const uploadBindings = (attachments?: readonly ChannelAttachment[]) =>
  attachments?.length ? { attachments: messageAttachmentBindings(attachments) } : {};

function registerBlobAttachment(mediaStore: MessageAttachmentMediaStore, attachment: ChannelAttachment, blob: Blob): ChannelAttachment | null {
  if (!mediaStore.active || mediaStore.released) return null;
  const url = URL.createObjectURL(blob);
  mediaStore.objectUrls.add(url);
  return { ...attachment, url, localMediaBlob: blob } as ChannelAttachment;
}

export function useChannelInlineComments(options: {
  readonly channel: LiveChannel | null;
  readonly refreshSourceComments: (saved?: ChannelDocumentCommentView) => void;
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
    channel, refreshDocument, refreshSourceComments, token, isJoined, inPageMargin, mediaStore,
    activeReductionComposer, commentTarget, setActiveReductionComposer, threadById, threadsByTarget,
    cursorsByThread, localCursor, onCursorClick, onUnsentAction, onPromoteCommentToChannel, onOpenInternalAppLink,
  } = options;

  const reportHumanCursor = useReportHumanWorkingCursor();
  const handleCommentPresenceChange = useCallback((blockId: string, verb: "reading" | "writing" | "idle") => {
    if (blockId) reportHumanCursor(verb === "idle" ? { verb: "idle", blockId } : { blockId, verb, object: "评论" });
  }, [reportHumanCursor]);

  const [deliveryWarning, setDeliveryWarning] = useState<{ channelId: string; id: string }>();
  const [inFlightDraft, setInFlightDraft] = useState<(PendingCommentDraftSubmission & { readonly draft: CommentDraftAnchor }) | null>(null);
  const viewerFace = useViewerCommentFace();
  const zh = useReaderLocale() === "zh";
  const canComment = Boolean(isJoined && !inPageMargin && token && channel?.id);

  const mutateComment = useCallback(async (thread: InlineCommentThread<TimelineItem>, payload: ChannelDocumentCommentUpdateRequest) => {
    if (!canComment || !channel?.id || !token || (thread.legacy && payload.action !== "delete")) {
      throw new UserFacingProblem(zh ? "当前频道暂不支持更新此批注。" : "This channel doesn't support updating this comment yet.");
    }
    const result = await xmatrixApiRequest<{ deliveryFailed?: boolean; comment?: ChannelDocumentCommentView }>({
      url: WEB_PROXY_ROUTES.channel_document_comment(channel.id, thread.id), token, method: "POST", body: payload,
    });
    if (result.deliveryFailed) setDeliveryWarning({ channelId: channel.id, id: thread.id });
    else if (payload.action === "reply") {
      setDeliveryWarning(held => held?.channelId === channel.id && held.id === thread.id ? undefined : held);
    }
    if (thread.legacy) await refreshDocument?.();
    else refreshSourceComments(payload.action === "reply" ? result.comment : undefined);
  }, [canComment, channel?.id, token, refreshDocument, refreshSourceComments, zh]);

  const deleteComment = useStableCallback(async (thread: InlineCommentThread<TimelineItem>) => {
    if (!thread.legacy) {
      if (!thread.annotationVersion) throw new UserFacingProblem(zh ? "请刷新后再删除评论。" : "Refresh before deleting this comment.");
      return mutateComment(thread, { action: "delete", source: "annotation", version: thread.annotationVersion });
    }
    const entries = [thread.root, ...thread.replies].map((item) => {
      if (!item.messageId || item.writing || item.sendStatus) {
        throw new UserFacingProblem(zh ? "请等待评论发送完成后再删除。" : "Wait for this comment to finish sending before deleting it.");
      }
      return { id: item.messageId, version: item.entityVersion ?? 1 };
    });
    await mutateComment(thread, { action: "delete", source: "message", entries });
  });

  const commitCommentReply = useStableCallback(async (thread: InlineCommentThread<TimelineItem>, body: string, attachments?: readonly ChannelAttachment[]) => {
    await mutateComment(thread, { action: "reply", body, ...uploadBindings(attachments) });
  });

  const entry = useBlockStreamEntry(commentTarget?.messageId);
  const commentBody = commentTarget ? resolveBlockStreamProjection(entry, commentTarget).persistedOverlayBody ?? commentTarget.body : undefined;
  const projectedDraft = useMemo(
    () => (activeReductionComposer?.projectSelection && commentBody !== undefined ? activeReductionComposer.projectSelection(commentBody) : activeReductionComposer),
    [activeReductionComposer, commentBody],
  );

  const commitComposerDraft = useStableCallback(async (draft: CommentDraftAnchor, body: string, attachments?: readonly ChannelAttachment[]) => {
    if (!canComment || !channel?.id || !token || activeReductionComposer !== draft) {
      throw new UserFacingProblem(zh ? "当前频道暂不支持发送评论。" : "This channel doesn't support posting comments right now.");
    }
    const selected = (draft.projectSelection && commentBody !== undefined ? draft.projectSelection(commentBody) : projectedDraft) ?? draft;
    const { documentRange: range, documentSources: sources } = selected;
    const { anchor, focus, quote } = range;
    const effectiveQuote = quote || draft.quote;
    let request: ChannelDocumentCommentCreateRequest | null;
    if (selected.detached) {
      request = {
        startBlockId: draft.blockId, startCharOffset: 0,
        endBlockId: draft.blockId, endCharOffset: 0,
        quote: effectiveQuote, body,
      };
    } else if (!sources) {
      request = {
        startBlockId: anchor.blockId, startCharOffset: anchor.charOffset ?? 0,
        endBlockId: focus.blockId, endCharOffset: focus.charOffset ?? 0,
        quote: effectiveQuote, body,
      };
    } else {
      const view = await readDocumentWindow(channel.id, token, anchor.blockId, focus.blockId);
      request = pinSourceComment(view, sources, body);
    }
    if (!request) throw new UserFacingProblem(zh ? "当前频道暂不支持发送评论。" : "This channel doesn't support posting comments right now.");
    const pending: PendingCommentDraftSubmission & { readonly draft: CommentDraftAnchor } = {
      draft,
      blockId: draft.blockId,
      crossSource: Boolean(sources),
      body: body.trim(),
      attachmentCount: attachments?.length ?? 0,
      authorUserId: viewerFace?.kind === "user" ? viewerFace.id : undefined,
      existingIds: new Set(threadById.keys()),
    };
    setInFlightDraft(pending);
    try {
      const result = await xmatrixApiRequest<{ deliveryFailed?: boolean; comment: ChannelDocumentCommentView }>({
        url: WEB_PROXY_ROUTES.channel_document_comments(channel.id), method: "POST", token,
        body: { ...request, ...uploadBindings(attachments) },
      });
      if (result.deliveryFailed && result.comment?.id) setDeliveryWarning({ channelId: channel.id, id: result.comment.id });
      setActiveReductionComposer((current) => (current === draft ? null : current));
      refreshSourceComments(result.comment);
    } finally {
      setInFlightDraft((current) => (current?.draft === draft ? null : current));
    }
  });

  const uploadCommentAttachment = useStableCallback(async (file: File) =>
    canComment && channel && token ? uploadDocumentAttachment(channelVisibilityScope({ channelId: channel.id, spaceId: channel.spaceId, mode: channel.mode }), token, file) : null);

  const resolveCommentAttachment = useStableCallback(async (messageId: string, attachment: ChannelAttachment, commentId?: string): Promise<ChannelAttachment | null> => {
    try {
      if (commentId) {
        if (!channel?.id || !token || !threadById.has(commentId)) return null;
        const res = await xmatrixRawResponse(WEB_PROXY_ROUTES.channel_document_comment_attachment(channel.id, commentId, attachment.id), {
          headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
        });
        return res.ok ? registerBlobAttachment(mediaStore, attachment, await res.blob()) : null;
      }
      if (relayV2AttachmentMediaIdentity(attachment)) {
        return await resolveChannelAttachmentMedia({ client: productMessageAttachmentMediaClient, mediaStore, token, channelId: channel?.id, messageId, onUpdate: () => undefined }, attachment);
      }
      if (attachmentSource(attachment)) return attachment;
      if (!token || !channel?.id) return null;
      const result = await productMessageAttachmentMediaClient.loadMessageAttachment(token, { channelId: channel.id, messageId, attachmentId: attachment.id });
      return registerBlobAttachment(mediaStore, { ...attachment, ...result.attachment }, result.body);
    } catch {
      return null;
    }
  });

  const promoteThreadToChannel = useStableCallback(async (thread: InlineCommentThread<TimelineItem>) => {
    if (thread.sourceSpans || !channel?.id || !onPromoteCommentToChannel) return;
    const share = effectiveChannelShareState(channel);
    const sourceMessageUrl = share.publicId
      ? absoluteChannelDocumentUrl(channel, [], { kind: "block", blockId: thread.blockId })
      : channel.spaceId ? `${appAddressOrigin()}/app/${channel.spaceId}/channels/${channel.id}${formatChannelDocumentHash({ kind: "block", blockId: thread.blockId })}` : undefined;
    const openingBody = formatPromotedCommentOpeningMessage({
      quote: thread.quote, sourceChannelId: channel.id, sourceChannelName: channel.name, sourceMessageUrl,
      entries: [{ author: thread.root.author, body: thread.parsed.content }, ...thread.replies.map((r) => ({ author: r.author, body: r.body }))],
    });
    const created = await onPromoteCommentToChannel({ openingBody });
    if (created?.channelId) {
      await mutateComment(thread, {
        action: "reply",
        body: zh ? `已拆出至独立频道：channel:${created.channelId}` : `Moved to a separate flow: channel:${created.channelId}`,
      }).catch(() => undefined);
    }
    created?.open?.();
  });

  const draftLanded = useMemo(
    () => Boolean(
      inFlightDraft
      && inFlightDraft.draft === activeReductionComposer
      && hasLandedPendingCommentThread(threadById.values(), inFlightDraft),
    ),
    [activeReductionComposer, inFlightDraft, threadById],
  );

  useEffect(() => {
    if (draftLanded && inFlightDraft) {
      setActiveReductionComposer((current) => (current === inFlightDraft.draft ? null : current));
    }
  }, [draftLanded, inFlightDraft, setActiveReductionComposer]);

  const openReductionAnchorsByTarget = useMemo(() => {
    const map = new Map<string, readonly ReductionAnchorReference[]>();
    const targetIds = new Set<string>(threadsByTarget.keys());
    if (activeReductionComposer && !draftLanded) targetIds.add(activeReductionComposer.blockId);
    for (const targetId of targetIds) {
      const threads = threadsByTarget.get(targetId);
      const draftAnchor = canComment && !draftLanded && activeReductionComposer?.blockId === targetId
        ? {
            commentMessageId: "__draft__", stableKey: "__draft__",
            ...(projectedDraft?.detached ? { detached: true } : {}),
            quote: projectedDraft?.quote ?? "",
            range: projectedDraft?.detached ? undefined : projectedDraft?.range,
          }
        : null;
      if (!threads?.length && !draftAnchor) continue;
      map.set(targetId, [
        ...(threads ?? []).map((t) => ({
          commentMessageId: t.id, stableKey: commentThreadMountKey(t.root) || t.id,
          detached: t.parsed.detached, exactRange: t.parsed.exactRange, quote: t.parsed.quote, range: t.parsed.range,
          ...(t.root.author ? { author: t.root.author } : {}),
        })),
        ...(draftAnchor ? [draftAnchor] : []),
      ]);
    }
    return map;
  }, [activeReductionComposer, draftLanded, projectedDraft, canComment, threadsByTarget]);

  const resolveRowCommentState = useCallback(
    (messageId: string | undefined, _rowCommentThreads: readonly InlineCommentThread<TimelineItem>[] | undefined) =>
      ({ openReductionAnchors: messageId ? openReductionAnchorsByTarget.get(messageId) : undefined }),
    [openReductionAnchorsByTarget],
  );

  const openCommentLink = useMemo(() => {
    if (!onOpenInternalAppLink || !inPageMargin || !channel?.id) return onOpenInternalAppLink;
    const prefix = `/channels/${encodeURIComponent(channel.id)}`;
    return (href: string) => onOpenInternalAppLink(href.startsWith("#") && parseChannelDocumentHash(href) !== null ? `${prefix}${href}` : href);
  }, [channel?.id, inPageMargin, onOpenInternalAppLink]);

  const renderInlineCommentSlot = useCallback(
    (commentIds: readonly string[], anchorAlignments?: ReadonlyMap<string, InlineCommentAnchorAlignment>): ReactNode =>
      renderInlineCommentSlotItems({
        commentIds, anchorAlignments, activeComposer: activeReductionComposer,
        deliveryWarningId: deliveryWarning?.channelId === channel?.id ? deliveryWarning?.id : undefined,
        dismissDeliveryWarning: () => setDeliveryWarning(undefined),
        threadById, cursorsByThread, localCursor, onCursorClick,
        onCommentPresenceChange: !inPageMargin ? handleCommentPresenceChange : undefined,
        canEdit: canComment, canReply: canComment,
        renderBody: (markdown) => <RichMessageContent body={markdown} onOpenInternalAppLink={openCommentLink} />,
        onUploadImage: uploadCommentAttachment, resolveAttachment: resolveCommentAttachment,
        onCancelComposer: () => setActiveReductionComposer(null),
        onCommitComposerDraft: commitComposerDraft, onReplyToThread: commitCommentReply,
        onInitiateResolveThread: (thread) => mutateComment(thread, { action: "crystallize" }),
        onDeleteThread: token && channel?.id ? deleteComment : undefined,
        onDismissThread: (thread) => mutateComment(thread, { action: "resolve" }),
        onPromoteThreadToChannel: onPromoteCommentToChannel ? promoteThreadToChannel : undefined,
        onUnsentAction,
      }),
    [
      activeReductionComposer, deliveryWarning, openCommentLink, commitCommentReply, commitComposerDraft,
      canComment, uploadCommentAttachment, cursorsByThread, handleCommentPresenceChange, inPageMargin,
      deleteComment, channel?.id, token, localCursor, mutateComment, onCursorClick, onPromoteCommentToChannel,
      onUnsentAction, promoteThreadToChannel, resolveCommentAttachment, setActiveReductionComposer, threadById,
    ],
  );

  return { resolveRowCommentState, renderInlineCommentSlot };
}
