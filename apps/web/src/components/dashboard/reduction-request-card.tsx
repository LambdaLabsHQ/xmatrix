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
  COMMENT_PILL_BUTTON_CLASS,
  CollapsibleCommentBody,
  CommentAuthorMeta,
  CommentBubbleIcon,
  CommentPromoteButton,
  CommentResolveControls,
  CommentThreadFoldToggle,
  useCommentActionRunner,
  useCommentThreadWindow,
  useViewerCommentFace,
} from "@/components/ui/comment-thread-primitives";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { statusInkClass } from "@/components/ui/status-tone";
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
import {
  DEFAULT_INLINE_COMMENT_ALIGNMENT,
  type InlineCommentAnchorAlignment,
} from "./inline-comment-anchor-layout";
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


export function inlineCommentCardChrome(alignment?: InlineCommentAnchorAlignment) {
  const resolved = alignment ?? DEFAULT_INLINE_COMMENT_ALIGNMENT;
  const cardLeft = resolved.cardLeft > 0 ? resolved.cardLeft : 0;
  return {
    className: `app-paper-card relative w-full max-w-[28rem] min-w-0 px-3.5 py-3 ${resolved.showPointer ? "mt-1.5 mb-2" : "my-2"}`,
    style: cardLeft > 0
      ? { marginLeft: `${cardLeft}px`, maxWidth: `min(28rem, calc(100% - ${cardLeft}px))` }
      : undefined,
    dataAttrs: {
      "data-comment-anchor-aligned": resolved.showPointer ? "true" : "false",
      "data-comment-card-left": String(cardLeft),
      "data-comment-pointer-left": String(resolved.pointerLeft),
    },
    pointerNode: resolved.showPointer ? (
      <span
        aria-hidden="true"
        data-comment-anchor-pointer="true"
        style={{ left: `${resolved.pointerLeft}px` }}
        className="pointer-events-none absolute -top-[5px] size-2.5 -translate-x-1/2 rotate-45 rounded-[1.5px] bg-[inherit]"
      />
    ) : null,
  };
}

function useCommentPasteAttachments(
  onUploadImage?: (file: File) => Promise<ChannelAttachment | null>,
) {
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

  const handlePaste = (event: ReactClipboardEvent) => {
    if (!onUploadImage || !event.clipboardData) return;
    const files = extractTransferFiles(event.clipboardData);
    if (files.length === 0) return;
    event.preventDefault();
    setUploadError(null);
    setUploadingCount((count) => count + files.length);
    for (const file of files) {
      void onUploadImage(file)
        .then((uploaded) => {
          const url = uploaded?.url?.startsWith("blob:") ? uploaded.url : undefined;
          if (!mountedRef.current) {
            if (url) URL.revokeObjectURL(url);
            return;
          }
          if (!uploaded) {
            setUploadError("图片上传失败，请重试。");
            return;
          }
          if (url) previews.current.set(uploaded.id, url);
          setAttachments((prev) => [...prev, uploaded]);
        })
        .catch((err) => {
          if (!mountedRef.current) return;
          setUploadError(err instanceof Error && err.message ? err.message : "图片上传失败，请重试。");
        })
        .finally(() => {
          if (mountedRef.current) setUploadingCount((count) => Math.max(0, count - 1));
        });
    }
  };

  return {
    attachments,
    uploadingCount,
    uploadError,
    handlePaste,
    removeAttachment: (id: string) => {
      releasePreview(id);
      setAttachments((prev) => prev.filter((item) => item.id !== id));
    },
    clearAttachments: () => {
      for (const item of attachments) releasePreview(item.id);
      setAttachments([]);
      setUploadError(null);
    },
  };
}

/** In-flow paper comment composer embedded directly beneath the owning block. */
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
    return () => {
      presenceChangeRef.current?.("idle");
    };
  }, []);

  const submitting = actions.busyAction === "submit";
  const canSend = Boolean((text.trim() || paste.attachments.length > 0) && !submitting && paste.uploadingCount === 0);

  const handleSubmit = () => {
    if (!canSend) return;
    void actions.run("submit", async () => {
      await onSubmit(text.trim(), paste.attachments.length > 0 ? paste.attachments : undefined);
      paste.clearAttachments();
    }, "发送评论失败，请重试。");
  };

  if (submitting) {
    return <InlineCommentThreadCard
      commentId="__draft__" status="open" canEdit anchorAlignment={anchorAlignment}
      entries={[pendingCommentEntry(viewerFace, text, paste.attachments)]}
      renderBody={renderBody}
      serverActionsEnabled={false} replySubmitEnabled={false}
      showReplyPreview
    />;
  }

  const chrome = inlineCommentCardChrome(anchorAlignment);

  return (
    <PaperPopover
      ref={cardRef}
      data-reduction-request-card="composer"
      data-testid="reduction-request-composer"
      {...chrome.dataAttrs}
      onClick={(event) => event.stopPropagation()}
      style={chrome.style}
      className={chrome.className}
    >
      {chrome.pointerNode}
      <div ref={inputWrapRef} className="relative flex items-start gap-2">
        <span className="mt-0.5 shrink-0 text-foreground/70">
          {viewerFace
            ? <Face of={viewerFace} size="xs" shape="circle" />
            : <CommentBubbleIcon className="mt-0.5 size-3.5" />}
        </span>
        <InlineCommentTextarea
          inputRef={inputRef}
          rows={2}
          value={text}
          disabled={submitting}
          onPaste={paste.handlePaste}
          onFocus={() => onPresenceChange?.("writing")}
          onBlur={() => onPresenceChange?.("idle")}
          onText={(value) => {
            setText(value);
            onPresenceChange?.("writing");
          }}
          onSubmit={handleSubmit}
          onCancel={onCancel}
          placeholder="添加评论…"
        />
        {localCursor && (
          <LocalHumanInputCursor
            inputRef={inputRef}
            containerRef={inputWrapRef}
            label={localCursor.label}
            color={localCursor.color}
            face={localCursor.face}
            editable={!submitting}
            statusText="正在写"
          />
        )}
      </div>

      <PendingCommentAttachmentsStrip
        attachments={paste.attachments}
        uploadingCount={paste.uploadingCount}
        onRemove={paste.removeAttachment}
      />

      {(actions.error || paste.uploadError) && (
        <p role="alert" className={statusInkClass("alert", "mt-1 text-[12px]")}>
          {actions.error ?? paste.uploadError}
        </p>
      )}

      <div className="mt-2 flex items-center justify-end gap-1.5">
        <button
          type="button"
          disabled={submitting}
          onClick={onCancel}
          className={actionClass({ variant: "quiet", size: "sm" }, "cursor-pointer rounded-lg! font-normal")}
        >
          取消
        </button>
        <button
          type="button"
          data-action="submit-reduction-request"
          disabled={!canSend}
          onClick={handleSubmit}
          className={actionClass({ variant: "primary", size: "sm" }, "cursor-pointer")}
        >
          {submitting ? "发送中…" : "发送"}
        </button>
      </div>
    </PaperPopover>
  );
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

// A preview belongs to the open composer, never to shared history or the send journal.
function pendingCommentEntry(
  face: FaceOf | null, text: string, attachments: readonly ChannelAttachment[],
): CommentThreadEntry {
  return {
    id: "__pending__", author: face?.name ?? "You", face: face ?? undefined,
    body: text.trim(), attachments, sendStatus: "pending", sentAt: "",
  };
}

function renderPlacedCommentCursor(
  cursor: PlacedCommentCursor,
  blockId: string,
  options?: {
    readonly streaming?: boolean;
    readonly typing?: boolean;
    readonly className?: string;
    readonly onCursorClick?: (cursor: BlockAttachedCursorItem, event: ReactMouseEvent<HTMLButtonElement>) => void;
  },
) {
  const { descriptor } = cursor;
  const actorKey = `${descriptor.actorKind}:${descriptor.actorId}`;
  const live = descriptor.showCaret;
  return (
    <PageCollaborativeCursor
      key={actorKey}
      actorKey={actorKey}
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
      onFlagClick={options?.onCursorClick
        ? (event) => options.onCursorClick!(descriptor, event)
        : undefined}
    />
  );
}

/**
 * Renders a comment root/reply body identically across live-streaming (`writing`),
 * in-place `block_stream_v1` edits, optimistic pending sends, and persisted
 * history so writing and committed replies never diverge in layout or content.
 */
function InlineCommentEntryBody({
  commentId,
  entry,
  entryCursors,
  renderBody,
  onCursorClick,
}: {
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
  const isTyping = unifiedStream.advancing;
  const cursorBlockId = entry.messageId ?? commentId;
  // The enclosing row owns a different message. Match receipts to this entry
  // and offsets to its displayed Markdown, without the root's comment header.
  const invocationScope = useChannelBlockInvocationScope(entry.messageId ?? null, effectiveBody ?? "");
  const scope = useMemo(() => invocationScope ?? buildMentionReadMessageScope({
    displayBody: effectiveBody ?? "", contextOnly: true,
  }), [invocationScope, effectiveBody]);

  let cursorNodes: ReactNode = null;
  if (entryCursors && entryCursors.length > 0) {
    cursorNodes = (
      <span className="inline-flex flex-wrap items-center gap-1 align-baseline" data-comment-entry-writing={entry.writing ? "true" : undefined}>
        {entryCursors.map((cursor) => renderPlacedCommentCursor(cursor, cursorBlockId, {
          streaming: Boolean(entry.writing || blockStreamView?.streaming || unifiedStream.advancing),
          typing: isTyping,
          onCursorClick,
        }))}
      </span>
    );
  } else if (entry.writing) {
    const actorKind: "agent" | "user" = entry.senderKind === "user" ? "user" : "agent";
    const actorId = actorKind === "agent"
      ? (entry.senderInstanceId || entry.senderId || entry.author)
      : (entry.senderId || entry.author);
    const color = resolveWorkingCursorColor({ kind: actorKind, id: actorId, name: entry.author });
    cursorNodes = (
      <span className="inline-flex items-center align-baseline" data-comment-entry-writing="true">
        <PageCollaborativeCursor
          actorKey={`${actorKind}:${actorId}`}
          blockId={cursorBlockId}
          color={color}
          actorKind={actorKind}
          label={entry.author}
          statusText="正在写"
          face={entry.face}
          liveInstanceId={actorKind === "agent" && entry.senderInstanceId ? entry.senderInstanceId : undefined}
          live
          streaming
          typing={isTyping}
        />
      </span>
    );
  }
  return (
    <CollapsibleCommentBody
      contentKey={entry.body}
      cursors={cursorNodes}
      className="mt-1.5 text-[13.5px] leading-[1.6] text-foreground/90 [&_.rich-message]:mt-0 [&_.rich-message]:text-[13.5px] [&_.rich-message]:leading-[1.6] [&_.rich-message_p:not(:first-child)]:mt-1.5 [&_.rich-message_ul:not(:first-child)]:mt-1.5 [&_.rich-message_ul]:pl-[1.25em] [&_.rich-message_ol:not(:first-child)]:mt-1.5 [&_.rich-message_ol]:pl-[1.45em] [&_.rich-message_li+li]:mt-1 [&_.rich-message_li_ul]:mt-1 [&_.rich-message_li_ol]:mt-1 [&_.rich-message_blockquote:not(:first-child)]:mt-1.5 [&_.rich-message_pre:not(:first-child)]:mt-1.5"
    >
      <MentionReadMessageScopeProvider scope={scope}>
        {renderBody && effectiveBody !== undefined
          ? (effectiveBody ? renderBody(effectiveBody) : null)
          : entry.renderedBody}
      </MentionReadMessageScopeProvider>
    </CollapsibleCommentBody>
  );
}

interface CommentCardSharedProps {
  readonly canEdit: boolean;
  readonly onUploadImage?: (file: File) => Promise<ChannelAttachment | null>;
  readonly resolveAttachment?: CommentAttachmentResolver;
  readonly localCursor?: CommentThreadLocalCursor;
  readonly onCursorClick?: (cursor: BlockAttachedCursorItem, event: ReactMouseEvent<HTMLButtonElement>) => void;
}

/** Unified in-flow paper comment thread card embedded directly in the document body. */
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
  /** Gates server mutations (`resolve`, `dismiss`, `promote`) while keeping identical card chrome across pending -> persisted. */
  readonly showReplyPreview?: boolean;
  readonly serverActionsEnabled?: boolean;
  /** Gates reply submission while keeping the reply bar rendered with identical layout height across pending -> persisted. */
  readonly replySubmitEnabled?: boolean;
  readonly onInitiateResolve?: () => Promise<void>;
  readonly onDismiss?: () => Promise<void>;
  readonly onDelete?: () => Promise<void>;
  readonly onPromoteToChannel?: () => Promise<void>;
  readonly onReply?: (replyBody: string, attachments?: readonly ChannelAttachment[]) => Promise<void>;
}) {
  const resolveAttachment = useMemo<CommentAttachmentResolver | undefined>(() => loadAttachment
    ? (entryId, attachment) => loadAttachment(entryId, attachment, documentCommentId)
    : undefined, [loadAttachment, documentCommentId]);
  const [replyText, setReplyText] = useState("");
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
    setResolvedAttachments((prev) => {
      if (prev.get(key) === loaded) return prev;
      const next = new Map(prev);
      next.set(key, loaded);
      return next;
    });
  }, []);

  const lightboxOriginFor = useCallback((key: string) => {
    const origin = cardRef.current?.querySelector<HTMLElement>(`[data-lightbox-origin="${CSS.escape(key)}"]`);
    return origin?.querySelector("img") ?? origin ?? null;
  }, []);

  useEffect(() => {
    return () => {
      if (writingPresenceRef.current) {
        writingPresenceRef.current = false;
        presenceChangeRef.current?.("idle");
      }
    };
  }, []);

  const deleting = actions.busyAction === "delete";
  const submitting = actions.busyAction === "reply" || deleting;
  const resolving = actions.busyAction === "resolve" || actions.busyAction === "dismiss";
  const promoting = actions.busyAction === "promote";
  const canReply = Boolean(
    onReply
    && replySubmitEnabled
    && (replyText.trim() || paste.attachments.length > 0)
    && !actions.busyAction
    && paste.uploadingCount === 0,
  );

  const handleReplySubmit = () => {
    if (!canReply || !onReply) return;
    const bodyToSend = replyText.trim();
    const attachmentsToSend = paste.attachments.length > 0 ? paste.attachments : undefined;
    // Keep the draft and uploads until the server acknowledges the reply.
    void actions.run("reply", async () => {
      await onReply(bodyToSend, attachmentsToSend);
      setReplyText("");
      paste.clearAttachments();
    }, "回复失败，请重试。");
  };

  const actionControls = canEdit ? (
    <div className="ml-auto flex min-h-6 max-w-full flex-wrap items-center justify-end gap-1">
      {onPromoteToChannel && (
        <CommentPromoteButton
          busy={promoting}
          disabled={resolving || submitting || !serverActionsEnabled}
          onPromote={() => {
            if (!serverActionsEnabled) return;
            void actions.run("promote", onPromoteToChannel, "拆出频道失败，请重试。");
          }}
        />
      )}
      <CommentResolveControls
        status={status}
        busy={resolving || !serverActionsEnabled}
        onInitiateResolve={onInitiateResolve ? () => {
          if (!serverActionsEnabled) return;
          void actions.run("resolve", onInitiateResolve, "操作失败，请重试。");
        } : undefined}
        onDismiss={onDismiss ? () => {
          if (!serverActionsEnabled) return;
          void actions.run("dismiss", onDismiss, "操作失败，请重试。");
        } : undefined}
      />
      {onDelete && (
        <button
          type="button"
          data-action="delete-comment"
          aria-label="删除评论"
          title="删除评论"
          className={`${COMMENT_PILL_BUTTON_CLASS} hover:text-destructive`}
          disabled={!serverActionsEnabled || !!actions.busyAction || paste.uploadingCount > 0
            || entries.some(entry => entry.writing || entry.sendStatus || !entry.messageId)}
          onClick={() => {
            const replies = entries.length - 1;
            const prompt = replies > 0 ? `删除这条评论和全部 ${replies} 条回复？` : "删除这条评论？";
            const draft = replyText.trim() || paste.attachments.length ? "未发送的回复也会丢失。" : "";
            if (window.confirm(prompt + draft)) void actions.run("delete", onDelete, "删除评论失败，请重试。");
          }}
        >
          {deleting ? <Loader2 aria-hidden="true" className="size-3.5 animate-spin" /> : <Trash2 aria-hidden="true" className="size-3.5" />}
        </button>
      )}
    </div>
  ) : null;

  const sendingReply = actions.busyAction === "reply";
  const threadWindow = useCommentThreadWindow(sendingReply
    ? [...entries, pendingCommentEntry(viewerFace, replyText, paste.attachments)]
    : entries);
  const galleryItems = useMemo(
    () => collectCommentGalleryItems(threadWindow.visibleEntries),
    [threadWindow.visibleEntries],
  );
  const activeLightboxKey = openLightboxKey && galleryItems.some((item) => item.key === openLightboxKey)
    ? openLightboxKey
    : null;
  const entryCursorsByKey = new Map<string, PlacedCommentCursor[]>();
  const threadFooterCursors: PlacedCommentCursor[] = [];
  const visibleEntryKeySet = new Set<string>();
  for (const entry of threadWindow.visibleEntries) {
    visibleEntryKeySet.add(entry.id);
    if (entry.messageId) visibleEntryKeySet.add(entry.messageId);
  }
  for (const cursor of cursors ?? []) {
    if (cursor.entryId && visibleEntryKeySet.has(cursor.entryId)) {
      const list = entryCursorsByKey.get(cursor.entryId);
      if (list) list.push(cursor);
      else entryCursorsByKey.set(cursor.entryId, [cursor]);
    } else {
      threadFooterCursors.push(cursor);
    }
  }

  const hasTopToolbar = threadWindow.collapsibleCount > 0 || threadWindow.visibleEntries.length === 0;

  const entryList = (
    <div className="min-w-0 space-y-2.5 break-words [overflow-wrap:anywhere]">
      {threadWindow.visibleEntries.map((entry, index) => {
        const entryCursors = (entry.messageId ? entryCursorsByKey.get(entry.messageId) : undefined)
          ?? entryCursorsByKey.get(entry.id);
        const inlinePlaces = collectInlineCommentAttachmentPlaces(entry.body, entry.attachments?.length ?? 0);
        const footerAttachments = unplacedCommentAttachments(entry.attachments, inlinePlaces);
        const drawPicture = entry.attachments && entry.attachments.length > 0
          ? (place: number | string) => {
              const attachment = mediaPlace(entry.attachments, place);
              if (!attachment) return null;
              const originKey = commentAttachmentOriginKey(entry.id, attachment.id);
              return (
                <CommentAttachmentItem
                  originKey={originKey}
                  messageId={entry.messageId}
                  attachment={attachment}
                  resolvedAttachment={resolvedAttachments.get(originKey)}
                  resolveAttachment={resolveAttachment}
                  onResolved={handleAttachmentResolved}
                  onOpenImage={setOpenLightboxKey}
                />
              );
            }
          : null;
        const showInlineActions = index === 0 && !hasTopToolbar && Boolean(actionControls);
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
                {entry.sendStatus === "pending" && (
                  <span className="shrink-0 text-[11px] text-muted-foreground">发送中…</span>
                )}
              </div>
              {showInlineActions ? actionControls : null}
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
                  {entry.sendError || (entry.sendStatus === "unconfirmed" ? "发送结果未确认" : "发送失败")}
                </span>
                {entry.onRetryFailed && (
                  <button
                    type="button"
                    onClick={entry.onRetryFailed}
                    className="cursor-pointer font-medium text-foreground underline underline-offset-2"
                  >
                    重试
                  </button>
                )}
                {entry.onDiscardFailed && (
                  <button
                    type="button"
                    onClick={entry.onDiscardFailed}
                    className="cursor-pointer text-muted-foreground hover:text-foreground"
                  >
                    删除
                  </button>
                )}
              </div>
            )}
            {footerAttachments.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {footerAttachments.map((attachment) => {
                  const originKey = commentAttachmentOriginKey(entry.id, attachment.id);
                  return (
                    <CommentAttachmentItem
                      key={attachment.id}
                      originKey={originKey}
                      messageId={entry.messageId}
                      attachment={attachment}
                      resolvedAttachment={resolvedAttachments.get(originKey)}
                      resolveAttachment={resolveAttachment}
                      onResolved={handleAttachmentResolved}
                      onOpenImage={setOpenLightboxKey}
                    />
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  const chrome = inlineCommentCardChrome(anchorAlignment);

  return (
    <PaperPopover
      ref={cardRef}
      data-reduction-request-card={status}
      data-comment-card-id={commentId}
      data-testid="inline-comment-thread"
      {...chrome.dataAttrs}
      onClick={(event) => {
        event.stopPropagation();
        if (!writingPresenceRef.current) onPresenceChange?.("reading");
      }}
      style={chrome.style}
      className={chrome.className}
    >
      {chrome.pointerNode}
      {hasTopToolbar && (
        <div
          data-comment-header-bar="true"
          className={
            threadWindow.visibleEntries.length > 0
              ? "mb-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-foreground/[0.07] pb-2"
              : "flex flex-wrap items-center justify-between gap-x-2 gap-y-1"
          }
        >
          <div className="min-w-0">
            <CommentThreadFoldToggle
              expanded={threadWindow.expanded}
              hiddenCount={threadWindow.hiddenCount}
              collapsibleCount={threadWindow.collapsibleCount}
              onToggle={() => threadWindow.setExpanded((prev) => !prev)}
            />
          </div>
          {actionControls}
        </div>
      )}
      {entryList}

      {threadFooterCursors.length > 0 && (
        <div
          data-comment-cursors={commentId}
          data-working-cursor-strip="true"
          className={WORKING_CURSOR_STRIP_CLASS_NAME}
        >
          {threadFooterCursors.map((cursor) =>
            renderPlacedCommentCursor(cursor, commentId, {
              className: "ml-0!",
              onCursorClick,
            }),
          )}
        </div>
      )}

      {(actions.error || paste.uploadError) && (
        <p role="alert" className={statusInkClass("alert", "mt-2 text-[12px]")}>
          {actions.error ?? paste.uploadError}
        </p>
      )}

      {dismissDeliveryWarning && (
        <div role="alert" className={statusInkClass("alert", "mt-2 text-[12px]")}>
          评论已保存，未能唤醒 Agent。
          <button type="button" className="ml-2 underline" onClick={dismissDeliveryWarning}>知道了</button>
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
            {viewerFace && (
              <span className="mt-0.5 shrink-0">
                <Face of={viewerFace} size="xs" shape="circle" />
              </span>
            )}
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
              onBlur={(event) => {
                writingPresenceRef.current = false;
                const stayedInsideCard = Boolean(
                  event.relatedTarget instanceof Node && cardRef.current?.contains(event.relatedTarget),
                );
                onPresenceChange?.(stayedInsideCard ? "reading" : "idle");
              }}
              onText={(value) => {
                setReplyText(value);
                writingPresenceRef.current = true;
                onPresenceChange?.("writing");
              }}
              onSubmit={handleReplySubmit}
              placeholder="回复…"
            />
            {localCursor && (
              <LocalHumanInputCursor
                inputRef={replyInputRef}
                containerRef={replyWrapRef}
                label={localCursor.label}
                color={localCursor.color}
                face={localCursor.face}
                editable={!submitting && replySubmitEnabled}
                statusText="正在写"
              />
            )}
            <button
              type="button"
              data-action="reply-reduction-request"
              disabled={!canReply}
              onClick={handleReplySubmit}
              aria-label="发送回复"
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
  readonly onReplyToThread: (
    thread: InlineCommentThread<T>,
    body: string,
    attachments?: readonly ChannelAttachment[],
  ) => Promise<void>;
  readonly onInitiateResolveThread: (thread: InlineCommentThread<T>) => void | Promise<void>;
  readonly onDeleteThread?: (thread: InlineCommentThread<T>) => Promise<void>;
  readonly onDismissThread: (thread: InlineCommentThread<T>) => void | Promise<void>;
  readonly onPromoteThreadToChannel?: (thread: InlineCommentThread<T>) => void | Promise<void>;
  readonly onUnsentAction?: (message: T, action: "retry" | "discard") => void;
  readonly canReply: boolean;
}): ReactNode {
  const nodes: ReactNode[] = [];
  for (const id of options.commentIds) {
    if (id === "__draft__" && options.activeComposer) {
      const draft = options.activeComposer;
      const targetId = draft.blockId;
      nodes.push(
        <InlineCommentComposerCard
          key={`draft:${targetId}:${draft.range.start}:${draft.range.end}`}
          anchorAlignment={options.anchorAlignments?.get("__draft__")}
          localCursor={options.localCursor}
          onPresenceChange={options.onCommentPresenceChange
            ? (verb) => options.onCommentPresenceChange!(targetId, verb)
            : undefined}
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
    const toEntry = (item: T, body: string): CommentThreadEntry => ({
      id: item.id,
      ...(item.messageId ? { messageId: item.messageId } : {}),
      author: item.author,
      ...(item.senderKind ? { senderKind: item.senderKind } : {}),
      ...(item.senderId ? { senderId: item.senderId } : {}),
      ...(item.senderInstanceId ? { senderInstanceId: item.senderInstanceId } : {}),
      ...(item.face ? { face: item.face } : {}),
      sentAt: item.sentAt,
      body,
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
    const entries: CommentThreadEntry[] = [
      toEntry(thread.root, thread.parsed.content),
      ...thread.replies.map((reply) => toEntry(reply, reply.body)),
    ];
    const mountKey = commentThreadMountKey(thread.root) || thread.id;
    const presenceBlockId = thread.root.messageId ?? thread.id;
    nodes.push(
      <InlineCommentThreadCard
        key={mountKey}
        commentId={thread.id}
        status={thread.parsed.status === "resolving" ? "resolving" : "open"}
        entries={entries}
        canEdit={cardState.showThreadChrome}
        anchorAlignment={options.anchorAlignments?.get(id)}
        cursors={options.cursorsByThread?.get(thread.id)}
        localCursor={options.localCursor}
        onCursorClick={options.onCursorClick}
        onPresenceChange={options.onCommentPresenceChange && thread.root.messageId
          ? (verb) => options.onCommentPresenceChange!(presenceBlockId, verb)
          : undefined}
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
        onPromoteToChannel={
          !thread.legacy && !thread.sourceSpans && options.onPromoteThreadToChannel
            ? async () => {
                await options.onPromoteThreadToChannel!(thread);
              }
            : undefined
        }
        onReply={
          !thread.legacy && cardState.showReplyBar
            ? async (replyBody, attachments) => {
                await options.onReplyToThread(thread, replyBody, attachments);
              }
            : undefined
        }
      />,
    );
  }
  return nodes.length > 0 ? <>{nodes}</> : null;
}
