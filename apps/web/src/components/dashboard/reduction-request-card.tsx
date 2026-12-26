"use client";

import { mediaPlace } from "./inline-attachments";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { ArrowUp, Loader2, Trash2 } from "lucide-react";
import { commentComposerHandoffDecision } from "@xmatrix/core-mbt";
import type { ChannelAttachment, FaceOf } from "@xmatrix/protocol";
import { Face } from "@/components/dashboard/face";
import { PageCollaborativeCursor } from "@/components/pages/collaborative-cursor";
import { LocalHumanInputCursor } from "@/components/pages/local-human-input-cursor";
import { actionClass } from "@/components/ui/action-tone";
import {
  COMMENT_PILL_BUTTON_CLASS, CollapsibleCommentBody, CommentAuthorMeta, CommentBubbleIcon,
  CommentPromoteButton, CommentResolveControls, CommentThreadFoldToggle,
  useCommentActionRunner, useCommentThreadWindow, useViewerCommentFace,
} from "@/components/ui/comment-thread-primitives";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { statusInkClass } from "@/components/ui/status-tone";
import { hasLandedPendingCommentReply, type PendingCommentSubmission } from "@/components/document/document-comments";
import { useReaderLocale } from "@/lib/onboarding-locale";
import type { PlacedCommentCursor } from "./channel-attention-projection";
import {
  collectCommentGalleryItems,
  collectInlineCommentAttachmentPlaces,
  commentAttachmentOriginKey,
  unplacedCommentAttachments,
} from "./comment-attachment-helpers";
import {
  CommentAttachmentItem,
  CommentImageLightbox,
  PendingCommentAttachmentsStrip,
  type CommentAttachmentResolver,
} from "./comment-attachments";
import { extractTransferFiles } from "./composer-attachment-drop";
import { InlineCommentTextarea } from "./inline-comment-textarea";
import { buildMentionReadMessageScope, MentionReadMessageScopeProvider, useChannelBlockInvocationScope } from "./mention-read-chip";
import { MessagePicturesContext } from "./inline-pictures";
import { DEFAULT_INLINE_COMMENT_ALIGNMENT, type InlineCommentAnchorAlignment } from "./inline-comment-anchor-layout";
import {
  commentThreadMountKey,
  type CommentDraftAnchor,
  type InlineCommentThread,
} from "./reduction-request";
import { resolveBlockStreamView } from "./channel-block-stream-store";
import { useSmoothStreamState } from "./smooth-stream-text";
import { useBlockStreamEntry } from "./use-channel-live";
import { WORKING_CURSOR_STRIP_CLASS_NAME, type BlockAttachedCursorItem } from "./working-cursor-row";
import { resolveWorkingCursorColor } from "./working-cursor-state";

export interface CommentThreadLocalCursor {
  readonly label: string;
  readonly color: string;
  readonly face: FaceOf;
}

interface CommentThreadEntry {
  readonly id: string;
  readonly messageId?: string;
  readonly author: string;
  readonly senderKind?: "user" | "agent" | "system" | "app";
  readonly senderId?: string;
  readonly senderInstanceId?: string;
  readonly face?: FaceOf;
  readonly sentAt: string;
  readonly body?: string;
  readonly renderedBody?: ReactNode;
  readonly writing?: boolean;
  readonly attachments?: readonly ChannelAttachment[];
  readonly sendStatus?: "pending" | "unconfirmed" | "failed";
  readonly sendError?: string;
  readonly onRetryFailed?: () => void;
  readonly onDiscardFailed?: () => void;
}

interface CommentCardSharedProps {
  readonly canEdit: boolean;
  readonly onUploadImage?: (file: File) => Promise<ChannelAttachment | null>;
  readonly resolveAttachment?: CommentAttachmentResolver;
  readonly localCursor?: CommentThreadLocalCursor;
  readonly onCursorClick?: (cursor: BlockAttachedCursorItem, event: ReactMouseEvent<HTMLButtonElement>) => void;
}

export interface CommentSlotMessageLike {
  readonly id: string;
  readonly messageId?: string;
  readonly clientMessageId?: string;
  readonly author: string;
  readonly senderKind?: "user" | "agent" | "system" | "app";
  readonly senderId?: string;
  readonly senderInstanceId?: string;
  readonly face?: FaceOf;
  readonly sentAt: string;
  readonly body: string;
  readonly writing?: boolean;
  readonly sendStatus?: "pending" | "unconfirmed" | "failed";
  readonly sendError?: string;
  readonly attachments?: readonly ChannelAttachment[];
}

export function inlineCommentCardChrome(alignment?: InlineCommentAnchorAlignment) {
  const resolved = alignment ?? DEFAULT_INLINE_COMMENT_ALIGNMENT;
  const cardLeft = resolved.cardLeft > 0 ? resolved.cardLeft : 0;
  return {
    className: `app-paper-card relative w-full max-w-[28rem] min-w-0 px-3.5 py-3 ${resolved.showPointer ? "mt-1.5 mb-2" : "my-2"}`,
    style: cardLeft > 0 ? {
      marginLeft: `${cardLeft}px`,
      maxWidth: `min(28rem, calc(100% - ${cardLeft}px))`,
    } : undefined,
    dataAttrs: {
      "data-comment-anchor-aligned": resolved.showPointer ? "true" : "false",
      "data-comment-card-left": String(cardLeft),
      "data-comment-pointer-left": String(resolved.pointerLeft),
    },
    pointerNode: resolved.showPointer ? (
      <span
        aria-hidden="true" data-comment-anchor-pointer="true" style={{ left: `${resolved.pointerLeft}px` }}
        className="pointer-events-none absolute -top-[5px] size-2.5 -translate-x-1/2 rotate-45 rounded-[1.5px] bg-[inherit]"
      />
    ) : null,
  };
}

function useCommentPasteAttachments(onUploadImage?: (file: File) => Promise<ChannelAttachment | null>) {
  const [attachments, setAttachments] = useState<readonly ChannelAttachment[]>([]);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const previews = useRef(new Map<string, string>());
  const releasePreview = (id: string) => {
    const url = previews.current.get(id);
    if (url) URL.revokeObjectURL(url);
    previews.current.delete(id);
  };

  useEffect(() => {
    mountedRef.current = true;
    const urls = previews.current;
    return () => {
      mountedRef.current = false;
      for (const url of urls.values()) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  const zh = useReaderLocale() === "zh";
  const handlePaste = (event: ReactClipboardEvent) => {
    if (!onUploadImage || !event.clipboardData) return;
    const files = extractTransferFiles(event.clipboardData);
    if (files.length === 0) return;
    event.preventDefault();
    setUploadError(null);
    setUploadingCount((c) => c + files.length);
    const uploadFallback = zh ? "图片上传失败，请重试。" : "Image upload failed. Please try again.";
    for (const file of files) {
      void onUploadImage(file)
        .then((uploaded) => {
          const url = uploaded?.url?.startsWith("blob:") ? uploaded.url : undefined;
          if (!mountedRef.current) {
            if (url) URL.revokeObjectURL(url);
            return;
          }
          if (!uploaded) {
            setUploadError(uploadFallback);
            return;
          }
          if (url) previews.current.set(uploaded.id, url);
          setAttachments((prev) => [...prev, uploaded]);
        })
        .catch((err) => { if (mountedRef.current) setUploadError(err instanceof Error && err.message ? err.message : uploadFallback); })
        .finally(() => { if (mountedRef.current) setUploadingCount((c) => Math.max(0, c - 1)); });
    }
  };

  return {
    attachments, uploadingCount, uploadError, handlePaste,
    removeAttachment: (id: string) => {
      releasePreview(id);
      setAttachments((p) => p.filter((i) => i.id !== id));
    },
    clearAttachments: () => {
      for (const i of attachments) releasePreview(i.id);
      setAttachments([]);
      setUploadError(null);
    },
  };
}

const pendingCommentEntry = (
  face: FaceOf | null,
  text: string,
  attachments: readonly ChannelAttachment[],
): CommentThreadEntry => ({
  id: "__pending__", author: face?.name ?? "You", face: face ?? undefined,
  body: text.trim(), attachments, sendStatus: "pending", sentAt: "",
});

function InlineCommentComposerCard({
  anchorAlignment,
  localCursor,
  onPresenceChange,
  onUploadImage,
  onSubmit,
  renderBody,
  onCancel,
}: {
  readonly anchorAlignment?: InlineCommentAnchorAlignment;
  readonly localCursor?: CommentThreadLocalCursor;
  readonly onPresenceChange?: (verb: "writing" | "idle") => void;
  readonly onUploadImage?: (file: File) => Promise<ChannelAttachment | null>;
  readonly renderBody: (markdown: string) => ReactNode;
  readonly onSubmit: (body: string, attachments?: readonly ChannelAttachment[]) => Promise<void>;
  readonly onCancel: () => void;
}) {
  const zh = useReaderLocale() === "zh";
  const [text, setText] = useState("");
  const cardRef = useRef<HTMLDivElement | null>(null);
  const inputWrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const paste = useCommentPasteAttachments(onUploadImage);
  const actions = useCommentActionRunner();
  const viewerFace = useViewerCommentFace();
  const presenceChangeRef = useRef(onPresenceChange);
  presenceChangeRef.current = onPresenceChange;

  useEffect(() => {
    cardRef.current?.scrollIntoView({ block: "nearest" });
    inputRef.current?.focus({ preventScroll: true });
    presenceChangeRef.current?.("writing");
    return () => { presenceChangeRef.current?.("idle"); };
  }, []);

  const submitting = actions.busyAction === "submit";
  const canSend = Boolean((text.trim() || paste.attachments.length > 0) && !submitting && paste.uploadingCount === 0);
  const handleSubmit = () => {
    if (!canSend) return;
    void actions.run("submit", async () => {
      await onSubmit(text.trim(), paste.attachments.length > 0 ? paste.attachments : undefined);
      paste.clearAttachments();
    }, zh ? "发送评论失败，请重试。" : "Couldn't post comment. Please try again.");
  };

  if (submitting) {
    return (
      <InlineCommentThreadCard
        commentId="__draft__" status="open" canEdit anchorAlignment={anchorAlignment}
        entries={[pendingCommentEntry(viewerFace, text, paste.attachments)]}
        renderBody={renderBody} serverActionsEnabled={false} replySubmitEnabled={false} showReplyPreview
      />
    );
  }

  const chrome = inlineCommentCardChrome(anchorAlignment);
  return (
    <PaperPopover
      ref={cardRef}
      data-reduction-request-card="composer"
      data-testid="reduction-request-composer"
      {...chrome.dataAttrs}
      onClick={(e) => e.stopPropagation()}
      style={chrome.style}
      className={chrome.className}
    >
      {chrome.pointerNode}
      <div ref={inputWrapRef} className="relative flex items-start gap-2">
        <span className="mt-0.5 shrink-0 text-foreground/70">
          {viewerFace ? <Face
            of={viewerFace}
            size="xs"
            shape="circle"
          /> : <CommentBubbleIcon className="mt-0.5 size-3.5" />}
        </span>
        <InlineCommentTextarea
          inputRef={inputRef} rows={2} value={text} disabled={submitting} onPaste={paste.handlePaste}
          onFocus={() => onPresenceChange?.("writing")} onBlur={() => onPresenceChange?.("idle")}
          onText={(v) => {
            setText(v);
            onPresenceChange?.("writing");
          }}
          onSubmit={handleSubmit} onCancel={onCancel} placeholder={zh ? "添加评论…" : "Add a comment…"}
        />
        {localCursor && <LocalHumanInputCursor
          inputRef={inputRef}
          containerRef={inputWrapRef}
          label={localCursor.label}
          color={localCursor.color}
          face={localCursor.face}
          editable={!submitting}
          statusText={zh ? "正在写" : "Writing"}
        />}
      </div>
      <PendingCommentAttachmentsStrip
        attachments={paste.attachments}
        uploadingCount={paste.uploadingCount}
        onRemove={paste.removeAttachment}
      />
      {(actions.error || paste.uploadError) && <p
        role="alert"
        className={statusInkClass("alert", "mt-1 text-[12px]")}
      >{actions.error ?? paste.uploadError}</p>}
      <div className="mt-2 flex items-center justify-end gap-1.5">
        <button
          type="button"
          disabled={submitting}
          onClick={onCancel}
          className={actionClass({ variant: "quiet", size: "sm" }, "cursor-pointer rounded-lg! font-normal")}
        >{zh ? "取消" : "Cancel"}</button>
        <button
          type="button"
          data-action="submit-reduction-request"
          disabled={!canSend}
          onClick={handleSubmit}
          className={actionClass({ variant: "primary", size: "sm" }, "cursor-pointer")}
        >
          {submitting ? (zh ? "发送中…" : "Sending…") : (zh ? "发送" : "Send")}
        </button>
      </div>
    </PaperPopover>
  );
}

function renderPlacedCommentCursor(
  cursor: PlacedCommentCursor, blockId: string,
  options?: {
    readonly streaming?: boolean;
    readonly typing?: boolean;
    readonly className?: string;
    readonly onCursorClick?: (cursor: BlockAttachedCursorItem, event: ReactMouseEvent<HTMLButtonElement>) => void
  },
) {
  const { descriptor } = cursor;
  const live = descriptor.showCaret;
  return (
    <PageCollaborativeCursor
      key={`${descriptor.actorKind}:${descriptor.actorId}`}
      actorKey={`${descriptor.actorKind}:${descriptor.actorId}`}
      blockId={blockId}
      color={descriptor.color}
      actorKind={descriptor.actorKind}
      label={descriptor.label}
      statusText={descriptor.verbText || undefined}
      face={descriptor.face}
      liveInstanceId={live ? descriptor.liveInstanceId : undefined}
      live={live}
      parked={!live}
      streaming={options?.streaming}
      typing={options?.typing}
      className={options?.className}
      onFlagClick={options?.onCursorClick ? (e) => options.onCursorClick!(descriptor, e) : undefined}
    />
  );
}

function InlineCommentEntryBody({ commentId, entry, entryCursors, renderBody, onCursorClick }: {
  readonly commentId: string;
  readonly entry: CommentThreadEntry;
  readonly entryCursors?: readonly PlacedCommentCursor[];
  readonly renderBody?: (markdown: string) => ReactNode;
  readonly onCursorClick?: (cursor: BlockAttachedCursorItem, event: ReactMouseEvent<HTMLButtonElement>) => void;
}) {
  const blockStreamView = resolveBlockStreamView(useBlockStreamEntry(entry.messageId), undefined);
  const rawBody = blockStreamView?.text ?? entry.body;
  const unifiedStream = useSmoothStreamState(rawBody, Boolean(blockStreamView?.streaming));
  const effectiveBody = unifiedStream.text ?? rawBody;
  const cursorBlockId = entry.messageId ?? commentId;
  const invocationScope = useChannelBlockInvocationScope(entry.messageId ?? null, effectiveBody ?? "");
  const zh = useReaderLocale() === "zh";
  const scope = useMemo(() => invocationScope ?? buildMentionReadMessageScope({
    displayBody: effectiveBody ?? "",
    contextOnly: true,
  }), [invocationScope, effectiveBody]);

  let cursorNodes: ReactNode = null;
  if (entryCursors?.length) {
    cursorNodes = (
      <span className="inline-flex flex-wrap items-center gap-1 align-baseline" data-comment-entry-writing={entry.writing ? "true" : undefined}>
        {entryCursors.map((c) => renderPlacedCommentCursor(c, cursorBlockId, {
          streaming: Boolean(entry.writing || blockStreamView?.streaming || unifiedStream.advancing),
          typing: unifiedStream.advancing, onCursorClick,
        }))}
      </span>
    );
  } else if (entry.writing) {
    const actorKind: "agent" | "user" = entry.senderKind === "user" ? "user" : "agent";
    const actorId = actorKind === "agent" ? (entry.senderInstanceId || entry.senderId || entry.author) : (entry.senderId || entry.author);
    cursorNodes = (
      <span className="inline-flex items-center align-baseline" data-comment-entry-writing="true">
        <PageCollaborativeCursor
          actorKey={`${actorKind}:${actorId}`} blockId={cursorBlockId}
          color={resolveWorkingCursorColor({ kind: actorKind, id: actorId, name: entry.author })}
          actorKind={actorKind} label={entry.author} statusText={zh ? "正在写" : "Writing"} face={entry.face}
          liveInstanceId={actorKind === "agent" && entry.senderInstanceId ? entry.senderInstanceId : undefined}
          live streaming typing={unifiedStream.advancing}
        />
      </span>
    );
  }
  return (
    <CollapsibleCommentBody
      contentKey={entry.body} cursors={cursorNodes}
      className="mt-1.5 text-[13.5px] leading-[1.6] text-foreground/90 [&_.rich-message]:mt-0 [&_.rich-message]:text-[13.5px] [&_.rich-message]:leading-[1.6] [&_.rich-message_p:not(:first-child)]:mt-1.5 [&_.rich-message_ul:not(:first-child)]:mt-1.5 [&_.rich-message_ul]:pl-[1.25em] [&_.rich-message_ol:not(:first-child)]:mt-1.5 [&_.rich-message_ol]:pl-[1.45em] [&_.rich-message_li+li]:mt-1 [&_.rich-message_li_ul]:mt-1 [&_.rich-message_li_ol]:mt-1 [&_.rich-message_blockquote:not(:first-child)]:mt-1.5 [&_.rich-message_pre:not(:first-child)]:mt-1.5"
    >
      <MentionReadMessageScopeProvider scope={scope}>
        {renderBody && effectiveBody !== undefined ? (effectiveBody ? renderBody(effectiveBody) : null) : entry.renderedBody}
      </MentionReadMessageScopeProvider>
    </CollapsibleCommentBody>
  );
}

export function InlineCommentThreadCard({
  commentId,
  status,
  entries,
  canEdit,
  anchorAlignment,
  cursors,
  localCursor,
  onCursorClick,
  onPresenceChange,
  renderBody,
  showReplyPreview = false,
  serverActionsEnabled = true,
  replySubmitEnabled = true,
  onUploadImage,
  resolveAttachment: loadAttachment,
  documentCommentId,
  dismissDeliveryWarning,
  onInitiateResolve,
  onDismiss,
  onDelete,
  onPromoteToChannel,
  onReply,
}: CommentCardSharedProps & {
  readonly commentId: string;
  readonly status: "open" | "resolving";
  readonly documentCommentId?: string;
  readonly dismissDeliveryWarning?: () => void;
  readonly entries: readonly CommentThreadEntry[];
  readonly anchorAlignment?: InlineCommentAnchorAlignment;
  readonly cursors?: readonly PlacedCommentCursor[];
  readonly onPresenceChange?: (verb: "reading" | "writing" | "idle") => void;
  readonly renderBody?: (markdown: string) => ReactNode;
  readonly showReplyPreview?: boolean;
  readonly serverActionsEnabled?: boolean;
  readonly replySubmitEnabled?: boolean;
  readonly onInitiateResolve?: () => Promise<void>;
  readonly onDismiss?: () => Promise<void>;
  readonly onDelete?: () => Promise<void>;
  readonly onPromoteToChannel?: () => Promise<void>;
  readonly onReply?: (replyBody: string, attachments?: readonly ChannelAttachment[]) => Promise<void>;
}) {
  const resolveAttachment = useMemo<CommentAttachmentResolver | undefined>(
    () => (loadAttachment ? (entryId, att) => loadAttachment(entryId, att, documentCommentId) : undefined),
    [loadAttachment, documentCommentId],
  );
  const [replyText, setReplyText] = useState("");
  const [pendingReply, setPendingReply] = useState<PendingCommentSubmission | null>(null);
  const [resolvedAttachments, setResolvedAttachments] = useState<ReadonlyMap<string, ChannelAttachment>>(() => new Map());
  const [openLightboxKey, setOpenLightboxKey] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const replyWrapRef = useRef<HTMLDivElement | null>(null);
  const replyInputRef = useRef<HTMLTextAreaElement | null>(null);
  const writingPresenceRef = useRef(false);
  const presenceChangeRef = useRef(onPresenceChange);
  presenceChangeRef.current = onPresenceChange;
  const paste = useCommentPasteAttachments(onUploadImage);
  const actions = useCommentActionRunner();
  const viewerFace = useViewerCommentFace();

  const handleAttachmentResolved = useCallback((key: string, loaded: ChannelAttachment) => {
    setResolvedAttachments((prev) => (prev.get(key) === loaded ? prev : new Map(prev).set(key, loaded)));
  }, []);
  const lightboxOriginFor = useCallback((key: string) => {
    const origin = cardRef.current?.querySelector<HTMLElement>(`[data-lightbox-origin="${CSS.escape(key)}"]`);
    return origin?.querySelector("img") ?? origin ?? null;
  }, []);

  useEffect(() => () => { if (writingPresenceRef.current) {
    writingPresenceRef.current = false;
    presenceChangeRef.current?.("idle");
  } }, []);

  const deleting = actions.busyAction === "delete";
  const sendingReply = actions.busyAction === "reply";
  const submitting = sendingReply || deleting;
  const resolving = actions.busyAction === "resolve" || actions.busyAction === "dismiss";
  const canReply = Boolean(onReply && replySubmitEnabled && (replyText.trim() || paste.attachments.length > 0) && !actions.busyAction && paste.uploadingCount === 0);

  const zh = useReaderLocale() === "zh";
  const handleReplySubmit = () => {
    if (!canReply || !onReply) return;
    const bodyToSend = replyText.trim();
    const attachmentsToSend = paste.attachments.length > 0 ? paste.attachments : undefined;
    const submission: PendingCommentSubmission = {
      existingIds: new Set(entries.map((entry) => entry.id)),
      body: bodyToSend,
      attachmentCount: attachmentsToSend?.length ?? 0,
      authorUserId: viewerFace?.kind === "user" ? viewerFace.id : undefined,
    };
    setPendingReply(submission);
    void actions.run("reply", async () => {
      try {
        await onReply(bodyToSend, attachmentsToSend);
        setReplyText("");
        paste.clearAttachments();
      } finally {
        setPendingReply((current) => (current === submission ? null : current));
      }
    }, zh ? "回复失败，请重试。" : "Couldn't post reply. Please try again.");
  };

  const actionControls = canEdit ? (
    <div className="ml-auto flex min-h-6 max-w-full flex-wrap items-center justify-end gap-1">
      {onPromoteToChannel && (
        <CommentPromoteButton
          busy={actions.busyAction === "promote"}
          disabled={resolving || submitting || !serverActionsEnabled}
          onPromote={() => {
            if (serverActionsEnabled) {
              void actions.run(
                "promote",
                onPromoteToChannel,
                zh ? "拆出频道失败，请重试。" : "Couldn't turn into a channel. Please try again.",
              );
            }
          }}
        />
      )}
      <CommentResolveControls
        status={status} busy={resolving || !serverActionsEnabled}
        onInitiateResolve={onInitiateResolve ? () => {
          if (serverActionsEnabled) {
            void actions.run("resolve", onInitiateResolve, zh ? "操作失败，请重试。" : "Action failed. Please try again.");
          }
        } : undefined}
        onDismiss={onDismiss ? () => {
          if (serverActionsEnabled) {
            void actions.run("dismiss", onDismiss, zh ? "操作失败，请重试。" : "Action failed. Please try again.");
          }
        } : undefined}
      />
      {onDelete && (
        <button
          type="button" data-action="delete-comment"
          aria-label={zh ? "删除评论" : "Delete comment"}
          title={zh ? "删除评论" : "Delete comment"}
          className={`${COMMENT_PILL_BUTTON_CLASS} hover:text-destructive`}
          disabled={!serverActionsEnabled || Boolean(actions.busyAction) || paste.uploadingCount > 0 || entries.some((e) => e.writing || e.sendStatus || !e.messageId)}
          onClick={() => {
            const replies = entries.length - 1;
            const prompt = replies > 0
              ? (zh ? `删除这条评论和全部 ${replies} 条回复？` : `Delete this comment and all ${replies} ${replies === 1 ? "reply" : "replies"}?`)
              : (zh ? "删除这条评论？" : "Delete this comment?");
            const draft = replyText.trim() || paste.attachments.length
              ? (zh ? "未发送的回复也会丢失。" : " Your unsent reply will also be lost.")
              : "";
            if (window.confirm(prompt + draft)) {
              void actions.run("delete", onDelete, zh ? "删除评论失败，请重试。" : "Couldn't delete comment. Please try again.");
            }
          }}
        >
          {deleting ? <Loader2 aria-hidden="true" className="size-3.5 animate-spin" /> : <Trash2 aria-hidden="true" className="size-3.5" />}
        </button>
      )}
    </div>
  ) : null;

  const showPendingReply = sendingReply && !(pendingReply && hasLandedPendingCommentReply(entries, pendingReply));
  const threadWindow = useCommentThreadWindow(showPendingReply ? [...entries, pendingCommentEntry(viewerFace, replyText, paste.attachments)] : entries);
  const galleryItems = useMemo(() => collectCommentGalleryItems(threadWindow.visibleEntries), [threadWindow.visibleEntries]);
  const activeLightboxKey = openLightboxKey && galleryItems.some((i) => i.key === openLightboxKey) ? openLightboxKey : null;

  const entryCursorsByKey = new Map<string, PlacedCommentCursor[]>();
  const threadFooterCursors: PlacedCommentCursor[] = [];
  const visibleEntryKeySet = new Set(threadWindow.visibleEntries.flatMap((e) => (e.messageId ? [e.id, e.messageId] : [e.id])));
  for (const cursor of cursors ?? []) {
    if (cursor.entryId && visibleEntryKeySet.has(cursor.entryId)) {
      const list = entryCursorsByKey.get(cursor.entryId);
      if (list) list.push(cursor); else entryCursorsByKey.set(cursor.entryId, [cursor]);
    } else threadFooterCursors.push(cursor);
  }

  const hasTopToolbar = threadWindow.collapsibleCount > 0 || threadWindow.visibleEntries.length === 0;
  const renderAttachment = (entry: CommentThreadEntry, attachment: ChannelAttachment) => {
    const originKey = commentAttachmentOriginKey(entry.id, attachment.id);
    return (
      <CommentAttachmentItem
        key={attachment.id} originKey={originKey} messageId={entry.messageId} attachment={attachment}
        resolvedAttachment={resolvedAttachments.get(originKey)} resolveAttachment={resolveAttachment}
        onResolved={handleAttachmentResolved} onOpenImage={setOpenLightboxKey}
      />
    );
  };

  const chrome = inlineCommentCardChrome(anchorAlignment);
  return (
    <PaperPopover
      ref={cardRef}
      data-reduction-request-card={status}
      data-comment-card-id={commentId}
      data-testid="inline-comment-thread"
      {...chrome.dataAttrs}
      onClick={(e) => {
        e.stopPropagation();
        if (!writingPresenceRef.current) onPresenceChange?.("reading");
      }}
      style={chrome.style}
      className={chrome.className}
    >
      {chrome.pointerNode}
      {hasTopToolbar && (
        <div
          data-comment-header-bar="true"
          className={threadWindow.visibleEntries.length > 0
            ? "mb-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-foreground/[0.07] pb-2"
            : "flex flex-wrap items-center justify-between gap-x-2 gap-y-1"}
        >
          <div className="min-w-0">
            <CommentThreadFoldToggle
              expanded={threadWindow.expanded}
              hiddenCount={threadWindow.hiddenCount}
              collapsibleCount={threadWindow.collapsibleCount}
              onToggle={() => threadWindow.setExpanded((p) => !p)}
            />
          </div>
          {actionControls}
        </div>
      )}

      <div className="min-w-0 space-y-2.5 break-words [overflow-wrap:anywhere]">
        {threadWindow.visibleEntries.map((entry, index) => {
          const entryCursors = (entry.messageId ? entryCursorsByKey.get(entry.messageId) : undefined) ?? entryCursorsByKey.get(entry.id);
          const footerAttachments = unplacedCommentAttachments(entry.attachments, collectInlineCommentAttachmentPlaces(entry.body, entry.attachments?.length ?? 0));
          const drawPicture = entry.attachments?.length
            ? (place: number | string) => {
              const att = mediaPlace(entry.attachments, place);
              return att ? renderAttachment(entry, att) : null;
            }
            : null;
          return (
            <div
              key={entry.id}
              data-comment-entry-id={entry.messageId ?? entry.id}
              data-comment-entry-status={entry.sendStatus}
              className={index > 0 ? "min-w-0 border-t border-foreground/[0.06] pt-2.5" : "min-w-0"}
            >
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <div className="flex min-w-0 flex-auto items-center gap-1.5">
                  <CommentAuthorMeta author={entry.author} face={entry.face} timestamp={entry.sentAt} />
                  {entry.sendStatus === "pending" && <span className="shrink-0 text-[11px] text-muted-foreground">{zh ? "发送中…" : "Sending…"}</span>}
                </div>
                {index === 0 && !hasTopToolbar ? actionControls : null}
              </div>
              <MessagePicturesContext.Provider value={drawPicture}>
                <InlineCommentEntryBody
                  commentId={commentId}
                  entry={entry}
                  entryCursors={entryCursors}
                  renderBody={renderBody}
                  onCursorClick={onCursorClick}
                />
              </MessagePicturesContext.Provider>
              {(entry.sendStatus === "failed" || entry.sendStatus === "unconfirmed") && (
                <div role="alert" className="mt-1.5 flex flex-wrap items-center gap-2 text-[11.5px]">
                  <span className={statusInkClass("alert")}>
                    {entry.sendError || (entry.sendStatus === "unconfirmed"
                      ? (zh ? "发送结果未确认" : "Send not confirmed")
                      : (zh ? "发送失败" : "Failed to send"))}
                  </span>
                  {entry.onRetryFailed && <button
                    type="button"
                    onClick={entry.onRetryFailed}
                    className="cursor-pointer font-medium text-foreground underline underline-offset-2"
                  >{zh ? "重试" : "Retry"}</button>}
                  {entry.onDiscardFailed && <button
                    type="button"
                    onClick={entry.onDiscardFailed}
                    className="cursor-pointer text-muted-foreground hover:text-foreground"
                  >{zh ? "删除" : "Delete"}</button>}
                </div>
              )}
              {footerAttachments.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">{footerAttachments.map((att) => renderAttachment(entry, att))}</div>
              )}
            </div>
          );
        })}
      </div>

      {threadFooterCursors.length > 0 && (
        <div
          data-comment-cursors={commentId}
          data-working-cursor-strip="true"
          className={WORKING_CURSOR_STRIP_CLASS_NAME}
        >
          {threadFooterCursors.map((c) => renderPlacedCommentCursor(c, commentId, {
            className: "ml-0!",
            onCursorClick,
          }))}
        </div>
      )}
      {(actions.error || paste.uploadError) && <p
        role="alert"
        className={statusInkClass("alert", "mt-2 text-[12px]")}
      >{actions.error ?? paste.uploadError}</p>}
      {dismissDeliveryWarning && (
        <div role="alert" className={statusInkClass("alert", "mt-2 text-[12px]")}>
          {zh ? "评论已保存，未能唤醒 Agent。" : "Comment saved, but the agent could not be woken."}
          <button type="button" className="ml-2 underline" onClick={dismissDeliveryWarning}>{zh ? "知道了" : "Got it"}</button>
        </div>
      )}

      {canEdit && (onReply || showReplyPreview) && (
        <div className="mt-2.5 border-t border-foreground/[0.08] pt-2">
          <PendingCommentAttachmentsStrip
            attachments={sendingReply ? [] : paste.attachments}
            uploadingCount={paste.uploadingCount}
            onRemove={paste.removeAttachment}
          />
          <div ref={replyWrapRef} className="relative flex items-start gap-2">
            {viewerFace && <span className="mt-0.5 shrink-0"><Face
              of={viewerFace}
              size="xs"
              shape="circle"
            /></span>}
            <InlineCommentTextarea
              inputRef={replyInputRef}
              rows={1}
              value={sendingReply ? "" : replyText}
              disabled={submitting || !replySubmitEnabled}
              onPaste={paste.handlePaste}
              onFocus={() => {
                writingPresenceRef.current = true;
                onPresenceChange?.("writing");
              }}
              onBlur={(e) => {
                writingPresenceRef.current = false;
                onPresenceChange?.(e.relatedTarget instanceof Node && cardRef.current?.contains(e.relatedTarget) ? "reading" : "idle");
              }}
              onText={(v) => {
                setReplyText(v);
                writingPresenceRef.current = true;
                onPresenceChange?.("writing");
              }}
              onSubmit={handleReplySubmit}
              placeholder={zh ? "回复…" : "Reply…"}
            />
            {localCursor && <LocalHumanInputCursor
              inputRef={replyInputRef}
              containerRef={replyWrapRef}
              label={localCursor.label}
              color={localCursor.color}
              face={localCursor.face}
              editable={!submitting && replySubmitEnabled}
              statusText={zh ? "正在写" : "Writing"}
            />}
            <button
              type="button"
              data-action="reply-reduction-request"
              disabled={!canReply}
              onClick={handleReplySubmit}
              aria-label={zh ? "发送回复" : "Send reply"}
              className={actionClass({ variant: "primary", size: "icon-sm" }, "cursor-pointer")}
            >
              <ArrowUp aria-hidden="true" className="size-3.5" />
            </button>
          </div>
        </div>
      )}

      {activeLightboxKey && (
        <CommentImageLightbox
          items={galleryItems}
          resolvedByKey={resolvedAttachments}
          activeKey={activeLightboxKey}
          onActiveChange={setOpenLightboxKey}
          onClose={() => setOpenLightboxKey(null)}
          resolveAttachment={resolveAttachment}
          onResolved={handleAttachmentResolved}
          originFor={lightboxOriginFor}
        />
      )}
    </PaperPopover>
  );
}

export function renderInlineCommentSlotItems<T extends CommentSlotMessageLike>(options: CommentCardSharedProps & {
  readonly commentIds: readonly string[];
  readonly anchorAlignments?: ReadonlyMap<string, InlineCommentAnchorAlignment>;
  readonly activeComposer: CommentDraftAnchor | null;
  readonly deliveryWarningId?: string;
  readonly dismissDeliveryWarning: () => void;
  readonly threadById: ReadonlyMap<string, InlineCommentThread<T>>;
  readonly cursorsByThread?: ReadonlyMap<string, readonly PlacedCommentCursor[]>;
  readonly onCommentPresenceChange?: (blockId: string, verb: "reading" | "writing" | "idle") => void;
  readonly renderBody: (markdown: string) => ReactNode;
  readonly onCancelComposer: () => void;
  readonly onCommitComposerDraft: (draft: CommentDraftAnchor, body: string, attachments?: readonly ChannelAttachment[]) => Promise<void>;
  readonly onReplyToThread: (thread: InlineCommentThread<T>, body: string, attachments?: readonly ChannelAttachment[]) => Promise<void>;
  readonly onInitiateResolveThread: (thread: InlineCommentThread<T>) => void | Promise<void>;
  readonly onDeleteThread?: (thread: InlineCommentThread<T>) => Promise<void>;
  readonly onDismissThread: (thread: InlineCommentThread<T>) => void | Promise<void>;
  readonly onPromoteThreadToChannel?: (thread: InlineCommentThread<T>) => void | Promise<void>;
  readonly onUnsentAction?: (message: T, action: "retry" | "discard") => void;
  readonly canReply: boolean;
}): ReactNode {
  const toEntry = (item: T, body: string): CommentThreadEntry => ({
    id: item.id, author: item.author, sentAt: item.sentAt, body,
    ...(item.messageId ? { messageId: item.messageId } : {}),
    ...(item.senderKind ? { senderKind: item.senderKind } : {}),
    ...(item.senderId ? { senderId: item.senderId } : {}),
    ...(item.senderInstanceId ? { senderInstanceId: item.senderInstanceId } : {}),
    ...(item.face ? { face: item.face } : {}),
    ...(item.writing ? { writing: true } : {}),
    ...(item.attachments?.length ? { attachments: item.attachments } : {}),
    ...(item.sendStatus ? { sendStatus: item.sendStatus } : {}),
    ...(item.sendError ? { sendError: item.sendError } : {}),
    ...(options.onUnsentAction && (item.sendStatus === "failed" || item.sendStatus === "unconfirmed")
      ? {
        onRetryFailed: () => options.onUnsentAction!(item, "retry"),
        onDiscardFailed: () => options.onUnsentAction!(item, "discard"),
      }
      : {}),
  });

  const nodes: ReactNode[] = [];
  for (const id of options.commentIds) {
    if (id === "__draft__" && options.activeComposer) {
      const draft = options.activeComposer;
      nodes.push(
        <InlineCommentComposerCard
          key={`draft:${draft.blockId}:${draft.range.start}:${draft.range.end}`}
          anchorAlignment={options.anchorAlignments?.get("__draft__")}
          localCursor={options.localCursor}
          onPresenceChange={options.onCommentPresenceChange ? (v) => options.onCommentPresenceChange!(draft.blockId, v) : undefined}
          onUploadImage={options.onUploadImage}
          renderBody={options.renderBody}
          onCancel={options.onCancelComposer}
          onSubmit={(body, attachments) => options.onCommitComposerDraft(draft, body, attachments)}
        />,
      );
      continue;
    }
    const thread = options.threadById.get(id);
    if (!thread) continue;
    const cardState = commentComposerHandoffDecision({
      hasActiveComposer: false,
      composerMatchesRow: false,
      hasPendingClientId: false,
      optimisticThreadPresent: false,
      canEdit: options.canEdit,
      canReply: options.canReply && !thread.legacy,
      hasServerMessageId: Boolean(thread.root.messageId),
    });
    const presenceBlockId = thread.root.messageId ?? thread.id;
    nodes.push(
      <InlineCommentThreadCard
        key={commentThreadMountKey(thread.root) || thread.id}
        commentId={thread.id}
        status={thread.parsed.status === "resolving" ? "resolving" : "open"}
        entries={[toEntry(thread.root, thread.parsed.content), ...thread.replies.map((r) => toEntry(r, r.body))]}
        canEdit={cardState.showThreadChrome}
        anchorAlignment={options.anchorAlignments?.get(id)}
        cursors={options.cursorsByThread?.get(thread.id)}
        localCursor={options.localCursor}
        onCursorClick={options.onCursorClick}
        onPresenceChange={options.onCommentPresenceChange && thread.root.messageId ? (v) => options.onCommentPresenceChange!(presenceBlockId, v) : undefined}
        renderBody={options.renderBody}
        serverActionsEnabled={cardState.enableServerActions}
        replySubmitEnabled={cardState.enableReplySubmit}
        onUploadImage={options.onUploadImage}
        resolveAttachment={options.resolveAttachment}
        documentCommentId={thread.legacy ? undefined : thread.id}
        dismissDeliveryWarning={thread.id === options.deliveryWarningId ? options.dismissDeliveryWarning : undefined}
        onInitiateResolve={thread.legacy ? undefined : async () => options.onInitiateResolveThread(thread)}
        onDelete={options.onDeleteThread ? () => options.onDeleteThread!(thread) : undefined}
        onDismiss={thread.legacy ? undefined : async () => options.onDismissThread(thread)}
        onPromoteToChannel={!thread.legacy && !thread.sourceSpans && options.onPromoteThreadToChannel ? async () => { await options.onPromoteThreadToChannel!(thread); } : undefined}
        onReply={!thread.legacy && cardState.showReplyBar ? async (replyBody, atts) => { await options.onReplyToThread(thread, replyBody, atts); } : undefined}
      />,
    );
  }
  return nodes.length > 0 ? <>{nodes}</> : null;
}
