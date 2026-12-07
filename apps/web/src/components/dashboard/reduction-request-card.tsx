"use client";

import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type ReactNode,
} from "react";
import { ArrowUp, Loader2, Paperclip, X } from "lucide-react";
import { commentComposerHandoffDecision } from "@xmatrix/core-mbt";
import type { ChannelAttachment, FaceOf } from "@xmatrix/protocol";
import { Face } from "@/components/dashboard/face";
import {
  CommentAuthorMeta,
  CommentBubbleIcon,
  CommentPromoteButton,
  CommentResolveControls,
  commentAuthorFace,
  useCommentActionRunner,
  useViewerCommentFace,
} from "@/components/ui/comment-thread-primitives";
import { statusInkClass } from "@/components/ui/status-tone";
import { UserFacingProblem } from "@/lib/user-facing-error";
import { extractTransferFiles } from "./composer-attachment-drop";
import {
  commentThreadMountKey,
  formatReductionRequestBlock,
  markReductionRequestResolved,
  markReductionRequestResolving,
  type CommentDraftAnchor,
  type InlineCommentThread,
  type ParsedReductionRequest,
} from "./reduction-request";
import { useSmoothStreamState } from "./smooth-stream-text";
import { useLiveBlockEdit, useLiveReplyText } from "./use-channel-live";
import { WorkingCursorCaret } from "./workspace-shell-rich-message";

const COMMENT_UNSUPPORTED = "当前频道暂不支持发送评论。";

function isImageAttachment(attachment: Pick<ChannelAttachment, "kind" | "mimeType">): boolean {
  return attachment.kind === "image" || Boolean(attachment.mimeType?.startsWith("image/"));
}

function useCommentPasteAttachments(
  onUploadImage?: (file: File) => Promise<ChannelAttachment | null>,
) {
  const [attachments, setAttachments] = useState<readonly ChannelAttachment[]>([]);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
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
      const localPreviewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined;
      void onUploadImage(file)
        .then((uploaded) => {
          if (!mountedRef.current) {
            if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
            return;
          }
          if (!uploaded) {
            if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
            setUploadError("图片上传失败，请重试。");
            return;
          }
          const withPreview: ChannelAttachment =
            localPreviewUrl && !uploaded.url ? { ...uploaded, url: localPreviewUrl } : uploaded;
          setAttachments((prev) => [...prev, withPreview]);
        })
        .catch((err) => {
          if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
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
    removeAttachment: (id: string) => setAttachments((prev) => prev.filter((item) => item.id !== id)),
    clearAttachments: () => {
      setAttachments([]);
      setUploadError(null);
    },
  };
}

function PendingCommentAttachmentsStrip({
  attachments,
  uploadingCount,
  onRemove,
}: {
  readonly attachments: readonly ChannelAttachment[];
  readonly uploadingCount: number;
  readonly onRemove: (id: string) => void;
}) {
  if (attachments.length === 0 && uploadingCount === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      {attachments.map((attachment) => (
        <div
          key={attachment.id}
          className="relative inline-flex items-center gap-1.5 rounded-lg border border-border/60 bg-muted/40 p-1 pr-6 text-[11.5px] text-foreground"
        >
          {isImageAttachment(attachment) && attachment.url ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={attachment.url} alt={attachment.name} className="size-10 rounded object-cover" />
          ) : (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-muted-foreground">
              <Paperclip aria-hidden="true" className="size-3" />
              <span className="max-w-[10rem] truncate">{attachment.name}</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => onRemove(attachment.id)}
            aria-label={`移除 ${attachment.name}`}
            className="absolute top-1 right-1 inline-flex size-4 cursor-pointer items-center justify-center rounded-full bg-background/90 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
          >
            <X aria-hidden="true" className="size-2.5" />
          </button>
        </div>
      ))}
      {uploadingCount > 0 && (
        <span className="inline-flex items-center gap-1 text-[11.5px] text-muted-foreground">
          <Loader2 aria-hidden="true" className="size-3 animate-spin" />
          <span>上传中…</span>
        </span>
      )}
    </div>
  );
}

function CommentAttachmentItem({
  messageId,
  attachment,
  resolveUrl,
}: {
  readonly messageId?: string;
  readonly attachment: ChannelAttachment;
  readonly resolveUrl?: (messageId: string, attachment: ChannelAttachment) => Promise<string | null>;
}) {
  const [url, setUrl] = useState<string | null>(attachment.url ?? null);

  useEffect(() => {
    if (attachment.url) {
      setUrl(attachment.url);
      return;
    }
    if (!messageId || !resolveUrl || !isImageAttachment(attachment)) return;
    let active = true;
    void resolveUrl(messageId, attachment).then((loaded) => {
      if (active && loaded) setUrl(loaded);
    });
    return () => {
      active = false;
    };
  }, [attachment, messageId, resolveUrl]);

  if (isImageAttachment(attachment) && url) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={url}
        alt={attachment.name}
        className="max-h-56 max-w-full rounded-lg border border-border/50 object-contain"
      />
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-[11.5px] text-muted-foreground">
      <Paperclip aria-hidden="true" className="size-3" />
      <span className="max-w-[14rem] truncate">{attachment.name}</span>
    </span>
  );
}

/**
 * Compact inline avatar pin injected right at the end of a highlighted comment
 * passage so collapsed comments occupy zero extra lines and never split a sentence.
 */
function InlineCommentPinBadge({
  commentId,
  author,
  face,
  entryCount,
  active,
  onToggle,
}: {
  readonly commentId: string;
  readonly author: string;
  readonly face?: FaceOf;
  readonly entryCount: number;
  readonly active: boolean;
  readonly onToggle: () => void;
}) {
  const resolvedFace = face ?? commentAuthorFace({ authorLabel: author });
  return (
    <button
      type="button"
      data-comment-pin-id={commentId}
      data-comment-pin-active={active ? "true" : undefined}
      aria-label={`查看 ${author} 的评论（${entryCount} 条）`}
      title={`${author} 的评论`}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onToggle();
      }}
      className={`inline-flex h-5 cursor-pointer items-center gap-1 rounded-full border px-0.5 pr-1 text-[10.5px] font-medium leading-none transition ${
        active
          ? "border-[#f2b632] bg-[#f2b632]/20 text-foreground shadow-xs"
          : "border-[#f2b632]/65 bg-background/95 text-muted-foreground hover:border-[#f2b632] hover:text-foreground"
      }`}
    >
      <Face of={resolvedFace} size="xs" shape="circle" className="size-4! text-[9px]!" />
      {entryCount > 1 && <span className="pr-0.5 tabular-nums">{entryCount}</span>}
    </button>
  );
}

/** Anchored paper comment composer displayed inside `AnchoredCommentLayer` right under the selected words. */
function InlineCommentComposerCard({
  targetMessageId,
  quote,
  range,
  onUploadImage,
  onSubmit,
  onCancel,
}: {
  readonly targetMessageId: string;
  readonly quote: string;
  readonly range: CommentDraftAnchor["range"];
  readonly onUploadImage?: (file: File) => Promise<ChannelAttachment | null>;
  readonly onSubmit: (formattedBody: string, attachments?: readonly ChannelAttachment[]) => Promise<void>;
  readonly onCancel: () => void;
}) {
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const paste = useCommentPasteAttachments(onUploadImage);
  const actions = useCommentActionRunner();
  const viewerFace = useViewerCommentFace();

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  const submitting = actions.busyAction === "submit";
  const canSend = Boolean((text.trim() || paste.attachments.length > 0) && !submitting && paste.uploadingCount === 0);

  const handleSubmit = () => {
    if (!canSend) return;
    void actions.run("submit", async () => {
      const formatted = formatReductionRequestBlock({
        targetMessageId,
        quote,
        range,
        content: text.trim() || (paste.attachments[0]?.name ? `[${paste.attachments[0].name}]` : " "),
      });
      await onSubmit(formatted, paste.attachments.length > 0 ? paste.attachments : undefined);
      paste.clearAttachments();
    }, "发送评论失败，请重试。");
  };

  return (
    <div
      data-reduction-request-card="composer"
      data-testid="reduction-request-composer"
      className="min-w-0 text-foreground"
    >
      <div className="flex items-start gap-2">
        <span className="mt-0.5 shrink-0 text-foreground/70">
          {viewerFace
            ? <Face of={viewerFace} size="xs" shape="circle" />
            : <CommentBubbleIcon className="mt-0.5 size-3.5" />}
        </span>
        <textarea
          ref={inputRef}
          rows={2}
          value={text}
          disabled={submitting}
          onPaste={paste.handlePaste}
          onChange={(event) => {
            setText(event.target.value);
            event.currentTarget.style.height = "auto";
            event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 180)}px`;
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              onCancel();
            } else if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              handleSubmit();
            }
          }}
          placeholder="添加评论…"
          className="min-w-0 flex-1 resize-none bg-transparent text-[16px] leading-[1.55] text-foreground placeholder:text-muted-foreground/70 focus:outline-none md:text-[13.5px]"
        />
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

      <div className="mt-2 flex items-center justify-end gap-1.5 text-[12px]">
        <button
          type="button"
          disabled={submitting}
          onClick={onCancel}
          className="cursor-pointer rounded-full px-3 py-1 text-muted-foreground transition hover:bg-foreground/8 hover:text-foreground"
        >
          取消
        </button>
        <button
          type="button"
          data-action="submit-reduction-request"
          disabled={!canSend}
          onClick={handleSubmit}
          className="inline-flex cursor-pointer items-center rounded-full bg-foreground px-3.5 py-1 font-medium text-background transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span>{submitting ? "发送中…" : "发送"}</span>
        </button>
      </div>
    </div>
  );
}

interface CommentThreadEntry {
  readonly id: string;
  readonly messageId?: string;
  readonly author: string;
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

/**
 * Renders a comment root/reply body identically across live-streaming (`writing`),
 * in-place Agent edits (`useLiveBlockEdit`), optimistic pending sends, and persisted
 * history so writing and committed replies never diverge in layout or content.
 */
function InlineCommentEntryBody({
  messageId,
  body,
  renderedBody,
  writing,
  renderBody,
}: {
  readonly messageId?: string;
  readonly body?: string;
  readonly renderedBody?: ReactNode;
  readonly writing?: boolean;
  readonly renderBody?: (markdown: string) => ReactNode;
}) {
  const liveStream = useSmoothStreamState(useLiveReplyText(writing ? messageId : undefined));
  const liveBlockEdit = useLiveBlockEdit(!writing ? messageId : undefined);
  const liveEditStream = useSmoothStreamState(liveBlockEdit?.text);
  const liveEditBody = liveBlockEdit && liveEditStream.text !== undefined
    ? (liveBlockEdit.mode === "append" && body
        ? `${body}\n\n${liveEditStream.text}`
        : liveEditStream.text)
    : undefined;
  const effectiveBody = writing
    ? (liveStream.text ?? body ?? "")
    : (liveEditBody ?? body);
  return (
    <>
      {renderBody && effectiveBody !== undefined
        ? (effectiveBody ? renderBody(effectiveBody) : null)
        : renderedBody}
      {writing && (
        <span className="inline-flex items-center align-baseline" data-comment-entry-writing="true">
          <WorkingCursorCaret color="var(--primary)" />
        </span>
      )}
    </>
  );
}

interface CommentCardSharedProps {
  readonly canEdit: boolean;
  readonly onUploadImage?: (file: File) => Promise<ChannelAttachment | null>;
  readonly resolveAttachmentUrl?: (messageId: string, attachment: ChannelAttachment) => Promise<string | null>;
}

/** Unified paper comment thread card (anchored popover at selected passage, or fallback when target is outside window). */
export function InlineCommentThreadCard({
  commentId,
  status,
  entries,
  canEdit,
  renderBody,
  serverActionsEnabled = true,
  replySubmitEnabled = true,
  quotedPassage,
  onJumpToTarget,
  onUploadImage,
  resolveAttachmentUrl,
  onInitiateResolve,
  onDismiss,
  onPromoteToChannel,
  onReply,
  onReplyHere,
  onClose,
}: CommentCardSharedProps & {
  readonly commentId: string;
  readonly status: "open" | "resolving";
  readonly entries: readonly CommentThreadEntry[];
  readonly renderBody?: (markdown: string) => ReactNode;
  /** Gates server mutations (`resolve`, `dismiss`, `promote`) while keeping identical card chrome across pending -> persisted. */
  readonly serverActionsEnabled?: boolean;
  /** Gates reply submission while keeping the reply bar rendered with identical layout height across pending -> persisted. */
  readonly replySubmitEnabled?: boolean;
  readonly quotedPassage?: string;
  readonly onJumpToTarget?: () => void;
  readonly onInitiateResolve?: () => Promise<void>;
  readonly onDismiss?: () => Promise<void>;
  readonly onPromoteToChannel?: () => Promise<void>;
  readonly onReply?: (replyBody: string, attachments?: readonly ChannelAttachment[]) => Promise<void>;
  readonly onReplyHere?: () => void;
  readonly onClose?: () => void;
}) {
  const [replyText, setReplyText] = useState("");
  const replyInputRef = useRef<HTMLTextAreaElement | null>(null);
  const paste = useCommentPasteAttachments(onUploadImage);
  const actions = useCommentActionRunner();
  const viewerFace = useViewerCommentFace();

  const submitting = actions.busyAction === "reply";
  const resolving = actions.busyAction === "resolve" || actions.busyAction === "dismiss";
  const promoting = actions.busyAction === "promote";
  const canReply = Boolean(
    onReply
    && replySubmitEnabled
    && (replyText.trim() || paste.attachments.length > 0)
    && !submitting
    && paste.uploadingCount === 0,
  );

  const handleReplySubmit = () => {
    if (!canReply || !onReply) return;
    const bodyToSend = replyText.trim();
    const attachmentsToSend = paste.attachments.length > 0 ? paste.attachments : undefined;
    // Clear composer optimistically before awaiting so the pending reply renders
    // once inside the thread without duplicating text in the input box.
    setReplyText("");
    paste.clearAttachments();
    if (replyInputRef.current) replyInputRef.current.style.height = "auto";
    void actions.run("reply", async () => {
      try {
        await onReply(bodyToSend, attachmentsToSend);
      } catch (err) {
        setReplyText((current) => (current ? current : bodyToSend));
        throw err;
      }
    }, "回复失败，请重试。");
  };

  return (
    <div
      data-reduction-request-card={status}
      data-comment-card-id={commentId}
      data-testid="inline-comment-thread"
      className={quotedPassage ? "my-1.5 w-fit max-w-full min-w-0 border-s-2 border-border ps-3 text-foreground" : "min-w-0 text-foreground"}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        {quotedPassage ? (
          <div className="flex min-w-0 items-center gap-1.5 text-[12px] text-muted-foreground">
            <span className="text-foreground/75">
              <CommentBubbleIcon className="size-3.5" />
            </span>
            {onJumpToTarget ? (
              <button
                type="button"
                onClick={onJumpToTarget}
                className="max-w-[18rem] cursor-pointer truncate text-left hover:text-foreground hover:underline"
                title={quotedPassage}
              >
                “{quotedPassage}”
              </button>
            ) : (
              <span className="max-w-[18rem] truncate" title={quotedPassage}>
                “{quotedPassage}”
              </span>
            )}
          </div>
        ) : <span />}
        <div className="flex shrink-0 items-center gap-1">
          {canEdit && onPromoteToChannel && (
            <CommentPromoteButton
              busy={promoting}
              disabled={resolving || !serverActionsEnabled}
              onPromote={() => {
                if (!serverActionsEnabled) return;
                void actions.run("promote", onPromoteToChannel, "拆出频道失败，请重试。");
              }}
            />
          )}
          {canEdit && (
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
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="收起评论卡片"
              className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition hover:bg-foreground/8 hover:text-foreground"
            >
              <X aria-hidden="true" className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2.5 break-words [overflow-wrap:anywhere]">
        {entries.map((entry) => (
          <div
            key={entry.id}
            data-comment-entry-id={entry.messageId ?? entry.id}
            data-comment-entry-status={entry.sendStatus}
            className="min-w-0"
          >
            <div className="flex items-center gap-1.5">
              <CommentAuthorMeta author={entry.author} face={entry.face} timestamp={entry.sentAt} />
              {entry.sendStatus === "pending" && (
                <span className="text-[11px] text-muted-foreground">发送中…</span>
              )}
            </div>
            <div className="mt-1 pl-[26px] text-[13.5px] leading-[1.55] text-foreground/90 [&_.rich-message]:mt-0 [&_.rich-message]:text-[13.5px] [&_.rich-message]:leading-[1.55]">
              <InlineCommentEntryBody
                messageId={entry.messageId}
                body={entry.body}
                renderedBody={entry.renderedBody}
                writing={entry.writing}
                renderBody={renderBody}
              />
            </div>
            {(entry.sendStatus === "failed" || entry.sendStatus === "unconfirmed") && (
              <div role="alert" className="mt-1 flex flex-wrap items-center gap-2 pl-[26px] text-[11.5px]">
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
            {entry.attachments && entry.attachments.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5 pl-[26px]">
                {entry.attachments.map((attachment) => (
                  <CommentAttachmentItem
                    key={attachment.id}
                    messageId={entry.messageId}
                    attachment={attachment}
                    resolveUrl={resolveAttachmentUrl}
                  />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {(actions.error || paste.uploadError) && (
        <p role="alert" className={statusInkClass("alert", "mt-2 text-[12px]")}>
          {actions.error ?? paste.uploadError}
        </p>
      )}

      {canEdit && onReply && (
        <div className="mt-2.5 border-t border-border/50 pt-2">
          <PendingCommentAttachmentsStrip
            attachments={paste.attachments}
            uploadingCount={paste.uploadingCount}
            onRemove={paste.removeAttachment}
          />
          <div className="flex items-start gap-2">
            {viewerFace && (
              <span className="mt-0.5 shrink-0">
                <Face of={viewerFace} size="xs" shape="circle" />
              </span>
            )}
            <textarea
              ref={replyInputRef}
              rows={1}
              value={replyText}
              disabled={submitting}
              onPaste={paste.handlePaste}
              onChange={(event) => {
                setReplyText(event.target.value);
                event.currentTarget.style.height = "auto";
                event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 140)}px`;
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  handleReplySubmit();
                }
              }}
              placeholder="回复…"
              className="min-w-0 flex-1 resize-none bg-transparent text-[16px] leading-[1.55] text-foreground placeholder:text-muted-foreground/70 focus:outline-none md:text-[13.5px]"
            />
            <button
              type="button"
              data-action="reply-reduction-request"
              disabled={!canReply}
              onClick={handleReplySubmit}
              aria-label="发送回复"
              className="mt-0.5 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full bg-foreground text-background transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ArrowUp aria-hidden="true" className="size-3.5" />
            </button>
          </div>
        </div>
      )}
      {!onReply && onReplyHere && (
        <div className="mt-2 border-t border-border/40 pt-1.5 pl-[26px] text-[12px]">
          <button
            type="button"
            data-action="reply-reduction-request"
            onClick={onReplyHere}
            className="cursor-pointer font-medium text-muted-foreground transition hover:text-foreground"
          >
            回复
          </button>
        </div>
      )}
    </div>
  );
}

export interface CommentSlotMessageLike {
  readonly id: string;
  readonly messageId?: string;
  readonly clientMessageId?: string;
  readonly author: string;
  readonly face?: FaceOf;
  readonly sentAt: string;
  readonly body: string;
  readonly writing?: boolean;
  readonly sendStatus?: "pending" | "unconfirmed" | "failed";
  readonly sendError?: string;
  readonly attachments?: readonly ChannelAttachment[];
}

export function renderInlineCommentPinItems<T extends CommentSlotMessageLike>(options: {
  readonly commentIds: readonly string[];
  readonly activeCommentId: string | null;
  readonly threadById: ReadonlyMap<string, InlineCommentThread<T>>;
  readonly onToggleComment: (commentId: string) => void;
}): ReactNode {
  const pins: ReactNode[] = [];
  for (const id of options.commentIds) {
    if (id === "__draft__") continue;
    const thread = options.threadById.get(id);
    if (!thread) continue;
    pins.push(
      <InlineCommentPinBadge
        key={commentThreadMountKey(thread.root) || thread.id}
        commentId={thread.id}
        author={thread.root.author}
        face={thread.root.face}
        entryCount={1 + thread.replies.length}
        active={
          options.activeCommentId === thread.id
          || (Boolean(options.activeCommentId) && options.activeCommentId === commentThreadMountKey(thread.root))
        }
        onToggle={() => options.onToggleComment(thread.id)}
      />,
    );
  }
  return pins.length > 0 ? <>{pins}</> : null;
}

export function renderAnchoredCommentCard<T extends CommentSlotMessageLike>(options: CommentCardSharedProps & {
  readonly activeCommentId: string | null;
  readonly activeComposer: CommentDraftAnchor | null;
  readonly getMessageById: (id: string) => T | undefined;
  readonly threadById: ReadonlyMap<string, InlineCommentThread<T>>;
  readonly renderBody: (markdown: string) => ReactNode;
  readonly onCancelComposer: () => void;
  readonly onCloseThread: () => void;
  readonly onCommitComposerDraft: (anchor: T, body: string, attachments?: readonly ChannelAttachment[]) => Promise<void>;
  readonly onReplyToThread: (
    thread: InlineCommentThread<T>,
    body: string,
    attachments?: readonly ChannelAttachment[],
  ) => Promise<void>;
  readonly onInitiateResolveThread: (thread: InlineCommentThread<T>) => void | Promise<void>;
  readonly onDismissThread: (root: T, nextBody: string) => void | Promise<void>;
  readonly onPromoteThreadToChannel?: (thread: InlineCommentThread<T>) => void | Promise<void>;
  readonly onUnsentAction?: (message: T, action: "retry" | "discard") => void;
  readonly canReply: boolean;
}): ReactNode {
  if (!options.activeCommentId) return null;
  if (options.activeCommentId === "__draft__" && options.activeComposer) {
    const targetMessage = options.getMessageById(options.activeComposer.targetMessageId);
    return (
      <InlineCommentComposerCard
        key="__draft__"
        targetMessageId={options.activeComposer.targetMessageId}
        quote={options.activeComposer.quote}
        range={options.activeComposer.range}
        onUploadImage={options.onUploadImage}
        onCancel={options.onCancelComposer}
        onSubmit={async (formattedBody, attachments) => {
          if (!targetMessage) throw new UserFacingProblem(COMMENT_UNSUPPORTED);
          await options.onCommitComposerDraft(targetMessage, formattedBody, attachments);
        }}
      />
    );
  }
  const thread = options.threadById.get(options.activeCommentId);
  if (!thread) return null;
  const cardState = commentComposerHandoffDecision({
    hasActiveComposer: false,
    composerMatchesRow: false,
    hasPendingClientId: false,
    optimisticThreadPresent: false,
    canEdit: options.canEdit,
    canReply: options.canReply,
    hasServerMessageId: Boolean(thread.root.messageId),
  });
  const toEntry = (item: T, body: string): CommentThreadEntry => ({
    id: item.id,
    ...(item.messageId ? { messageId: item.messageId } : {}),
    author: item.author,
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
  return (
    <InlineCommentThreadCard
      key={mountKey}
      commentId={thread.id}
      status={thread.parsed.status === "resolving" ? "resolving" : "open"}
      entries={entries}
      canEdit={cardState.showThreadChrome}
      renderBody={options.renderBody}
      serverActionsEnabled={cardState.enableServerActions}
      replySubmitEnabled={cardState.enableReplySubmit}
      onUploadImage={options.onUploadImage}
      resolveAttachmentUrl={options.resolveAttachmentUrl}
      onClose={options.onCloseThread}
      onInitiateResolve={async () => {
        await options.onInitiateResolveThread(thread);
      }}
      onDismiss={async () => {
        await options.onDismissThread(thread.root, markReductionRequestResolved(thread.root.body));
        options.onCloseThread();
      }}
      onPromoteToChannel={
        options.onPromoteThreadToChannel
          ? async () => {
              await options.onPromoteThreadToChannel!(thread);
            }
          : undefined
      }
      onReply={
        cardState.showReplyBar
          ? async (replyBody, attachments) => {
              await options.onReplyToThread(thread, replyBody, attachments);
            }
          : undefined
      }
    />
  );
}

/** Orphan fallback when a comment's target message is outside the loaded timeline window. */
export function renderFallbackCommentCard<T extends CommentSlotMessageLike>(options: {
  readonly message: T;
  readonly parsed: ParsedReductionRequest;
  readonly displayBody: string;
  readonly renderedContent: ReactNode;
  readonly canEdit: boolean;
  readonly onJumpToTarget?: (targetMessageId: string) => void;
  readonly onInitiateResolve?: (message: T) => void | Promise<void>;
  readonly onEditBody: (message: T, nextBody: string, opts: { readonly notifyAgents: boolean; readonly baseBody: string }) => void | Promise<void>;
  readonly onReplyHere?: (message: T) => void;
}): ReactNode {
  const { message, parsed, displayBody, renderedContent, canEdit, onJumpToTarget, onInitiateResolve, onEditBody, onReplyHere } = options;
  return (
    <InlineCommentThreadCard
      commentId={message.messageId ?? message.id}
      status={parsed.status === "resolving" ? "resolving" : "open"}
      quotedPassage={parsed.quote || undefined}
      onJumpToTarget={onJumpToTarget ? () => onJumpToTarget(parsed.targetMessageId) : undefined}
      entries={[
        {
          id: message.id,
          ...(message.messageId ? { messageId: message.messageId } : {}),
          author: message.author,
          ...(message.face ? { face: message.face } : {}),
          sentAt: message.sentAt,
          renderedBody: renderedContent,
          ...(message.sendStatus ? { sendStatus: message.sendStatus } : {}),
          ...(message.sendError ? { sendError: message.sendError } : {}),
        },
      ]}
      canEdit={canEdit}
      serverActionsEnabled={Boolean(message.messageId)}
      replySubmitEnabled={Boolean(message.messageId)}
      onInitiateResolve={
        message.messageId && onInitiateResolve
          ? async () => { await onInitiateResolve(message); }
          : message.messageId
            ? async () => { await onEditBody(message, markReductionRequestResolving(displayBody), { notifyAgents: true, baseBody: message.body }); }
            : undefined
      }
      onDismiss={
        message.messageId
          ? async () => { await onEditBody(message, markReductionRequestResolved(displayBody), { notifyAgents: false, baseBody: message.body }); }
          : undefined
      }
      onReplyHere={onReplyHere ? () => onReplyHere(message) : undefined}
    />
  );
}
