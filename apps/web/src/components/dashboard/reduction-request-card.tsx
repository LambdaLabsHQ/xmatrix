"use client";

import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type ReactNode,
} from "react";
import { ArrowUp, Loader2, Paperclip, X } from "lucide-react";
import type { ChannelAttachment } from "@xmatrix/protocol";
import {
  CommentAuthorMeta,
  CommentBubbleIcon,
  CommentPromoteButton,
  CommentResolveControls,
  useCommentActionRunner,
} from "@/components/ui/comment-thread-primitives";
import { statusInkClass } from "@/components/ui/status-tone";
import { UserFacingProblem } from "@/lib/user-facing-error";
import { extractTransferFiles } from "./composer-attachment-drop";
import {
  formatReductionRequestBlock,
  markReductionRequestResolved,
  markReductionRequestResolving,
  type CommentDraftAnchor,
  type InlineCommentThread,
  type ParsedReductionRequest,
} from "./reduction-request";

const COMMENT_UNSUPPORTED = "当前频道暂不支持发送评论。";
const INLINE_PAPER_CARD_CLASS = "my-1.5 min-w-0 border-s-2 border-border ps-3 text-foreground";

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

/** In-flow paper comment composer injected directly beneath the highlighted block. */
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
  const cardRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const paste = useCommentPasteAttachments(onUploadImage);
  const actions = useCommentActionRunner();

  useEffect(() => {
    cardRef.current?.scrollIntoView({ block: "nearest" });
    inputRef.current?.focus();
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
      ref={cardRef}
      data-reduction-request-card="composer"
      data-testid="reduction-request-composer"
      onClick={(event) => event.stopPropagation()}
      className={`w-full max-w-[32rem] py-1 ${INLINE_PAPER_CARD_CLASS}`}
    >
      <div className="flex items-start gap-2">
        <span className="mt-1 text-foreground/70">
          <CommentBubbleIcon className="size-3.5" />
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
  readonly sentAt: string;
  readonly renderedBody: ReactNode;
  readonly attachments?: readonly ChannelAttachment[];
}

/** In-flow paper comment thread card rendered directly beneath the exact owning block. */
function InlineCommentThreadCard({
  commentId,
  status,
  entries,
  canEdit,
  onUploadImage,
  resolveAttachmentUrl,
  onInitiateResolve,
  onDismiss,
  onPromoteToChannel,
  onReply,
}: {
  readonly commentId: string;
  readonly status: "open" | "resolving";
  readonly entries: readonly CommentThreadEntry[];
  readonly canEdit: boolean;
  readonly onUploadImage?: (file: File) => Promise<ChannelAttachment | null>;
  readonly resolveAttachmentUrl?: (messageId: string, attachment: ChannelAttachment) => Promise<string | null>;
  readonly onInitiateResolve?: () => Promise<void>;
  readonly onDismiss?: () => Promise<void>;
  readonly onPromoteToChannel?: () => Promise<void>;
  readonly onReply?: (replyBody: string, attachments?: readonly ChannelAttachment[]) => Promise<void>;
}) {
  const [replyText, setReplyText] = useState("");
  const paste = useCommentPasteAttachments(onUploadImage);
  const actions = useCommentActionRunner();

  const submitting = actions.busyAction === "reply";
  const resolving = actions.busyAction === "resolve" || actions.busyAction === "dismiss";
  const promoting = actions.busyAction === "promote";
  const canReply = Boolean(
    onReply && (replyText.trim() || paste.attachments.length > 0) && !submitting && paste.uploadingCount === 0,
  );

  const handleReplySubmit = () => {
    if (!canReply || !onReply) return;
    void actions.run("reply", async () => {
      await onReply(replyText.trim(), paste.attachments.length > 0 ? paste.attachments : undefined);
      setReplyText("");
      paste.clearAttachments();
    }, "回复失败，请重试。");
  };

  return (
    <div
      data-reduction-request-card={status}
      data-comment-card-id={commentId}
      data-testid="inline-comment-thread"
      onClick={(event) => event.stopPropagation()}
      className={`w-fit max-w-full ${INLINE_PAPER_CARD_CLASS}`}
    >
      <div className="flex items-start gap-2.5 py-1">
        <div className="min-w-0 flex-1 space-y-2 break-words [overflow-wrap:anywhere]">
          {entries.map((entry) => (
            <div key={entry.id} className="min-w-0">
              <CommentAuthorMeta author={entry.author} timestamp={entry.sentAt} />
              <div className="mt-0.5 text-[13.5px] leading-[1.55] text-foreground/90 [&_.rich-message]:mt-0 [&_.rich-message]:text-[13.5px] [&_.rich-message]:leading-[1.55]">
                {entry.renderedBody}
              </div>
              {entry.attachments && entry.attachments.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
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
        {canEdit && (
          <div className="flex shrink-0 items-center gap-1">
            {onPromoteToChannel && (
              <CommentPromoteButton
                busy={promoting}
                disabled={resolving}
                onPromote={() => void actions.run("promote", onPromoteToChannel, "拆出频道失败，请重试。")}
              />
            )}
            <CommentResolveControls
              status={status}
              busy={resolving}
              onInitiateResolve={onInitiateResolve ? () => void actions.run("resolve", onInitiateResolve, "操作失败，请重试。") : undefined}
              onDismiss={onDismiss ? () => void actions.run("dismiss", onDismiss, "操作失败，请重试。") : undefined}
            />
          </div>
        )}
      </div>

      {(actions.error || paste.uploadError) && (
        <p role="alert" className={statusInkClass("alert", "px-3.5 pb-1.5 text-[12px]")}>
          {actions.error ?? paste.uploadError}
        </p>
      )}

      {canEdit && onReply && (
        <div className="border-t border-border/50 px-3 py-1.5">
          <PendingCommentAttachmentsStrip
            attachments={paste.attachments}
            uploadingCount={paste.uploadingCount}
            onRemove={paste.removeAttachment}
          />
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={replyText}
              disabled={submitting}
              onPaste={paste.handlePaste}
              onChange={(event) => setReplyText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  handleReplySubmit();
                }
              }}
              placeholder="回复…"
              className="min-w-0 flex-1 bg-transparent text-[16px] text-foreground placeholder:text-muted-foreground/70 focus:outline-none md:text-[13px]"
            />
            <button
              type="button"
              data-action="reply-reduction-request"
              disabled={!canReply}
              onClick={handleReplySubmit}
              aria-label="发送回复"
              className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full bg-foreground text-background transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ArrowUp aria-hidden="true" className="size-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Quiet fallback card for an open comment whose target passage is outside the loaded window. */
export function ReductionRequestCard({
  parsed,
  rawBody,
  author,
  canEdit,
  presentedContent,
  onJumpToTarget,
  onInitiateResolve,
  onSaveEdit,
  onReplyHere,
}: {
  readonly parsed: ParsedReductionRequest;
  readonly rawBody: string;
  readonly author: string;
  readonly canEdit: boolean;
  readonly presentedContent: ReactNode;
  readonly onJumpToTarget?: (targetMessageId: string) => void;
  readonly onInitiateResolve?: () => Promise<void>;
  readonly onSaveEdit?: (nextBody: string) => Promise<void>;
  readonly onReplyHere?: () => void;
}) {
  const actions = useCommentActionRunner();
  const status: "open" | "resolving" = parsed.status === "resolving" ? "resolving" : "open";
  const busy = actions.busyAction !== null;

  return (
    <div data-reduction-request-card={status} className={`w-fit max-w-full px-3.5 py-2.5 ${INLINE_PAPER_CARD_CLASS}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 text-[12px] text-muted-foreground">
          <span className="text-foreground/75">
            <CommentBubbleIcon className="size-3.5" />
          </span>
          <span className="truncate font-medium text-foreground">{author}</span>
          {parsed.quote && (
            <button
              type="button"
              onClick={() => onJumpToTarget?.(parsed.targetMessageId)}
              className="max-w-[18rem] cursor-pointer truncate text-left hover:text-foreground hover:underline"
              title={parsed.quote}
            >
              “{parsed.quote}”
            </button>
          )}
        </div>
        {canEdit && (onInitiateResolve || onSaveEdit) && (
          <CommentResolveControls
            status={status}
            busy={busy}
            onInitiateResolve={() => void actions.run(
              "resolve",
              async () => {
                if (onInitiateResolve) await onInitiateResolve();
                else if (onSaveEdit) await onSaveEdit(markReductionRequestResolving(rawBody));
              },
              "操作失败，请重试。",
            )}
            onDismiss={onSaveEdit
              ? () => void actions.run("dismiss", () => onSaveEdit(markReductionRequestResolved(rawBody)), "操作失败，请重试。")
              : undefined}
          />
        )}
      </div>
      <div className="mt-1.5 text-[13.5px] leading-[1.55] text-foreground/90">{presentedContent}</div>
      {onReplyHere && (
        <div className="mt-2 border-t border-border/40 pt-1.5 text-[12px]">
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
  readonly author: string;
  readonly sentAt: string;
  readonly body: string;
  readonly attachments?: readonly ChannelAttachment[];
}

export function renderInlineCommentSlotItems<T extends CommentSlotMessageLike>(options: {
  readonly commentIds: readonly string[];
  readonly activeComposer: CommentDraftAnchor | null;
  readonly getMessageById: (id: string) => T | undefined;
  readonly threadById: ReadonlyMap<string, InlineCommentThread<T>>;
  readonly canEdit: boolean;
  readonly renderBody: (markdown: string) => ReactNode;
  readonly onUploadImage?: (file: File) => Promise<ChannelAttachment | null>;
  readonly resolveAttachmentUrl?: (messageId: string, attachment: ChannelAttachment) => Promise<string | null>;
  readonly onCancelComposer: () => void;
  readonly onCommitComment: (anchor: T, body: string, attachments?: readonly ChannelAttachment[]) => Promise<void>;
  readonly onInitiateResolveThread: (thread: InlineCommentThread<T>) => void | Promise<void>;
  readonly onDismissThread: (root: T, nextBody: string) => void | Promise<void>;
  readonly onPromoteThreadToChannel?: (thread: InlineCommentThread<T>) => void | Promise<void>;
  readonly canReply: boolean;
}): ReactNode {
  const nodes: ReactNode[] = [];
  for (const id of options.commentIds) {
    if (id === "__draft__" && options.activeComposer) {
      const targetMessage = options.getMessageById(options.activeComposer.targetMessageId);
      nodes.push(
        <InlineCommentComposerCard
          key="__draft__"
          targetMessageId={options.activeComposer.targetMessageId}
          quote={options.activeComposer.quote}
          range={options.activeComposer.range}
          onUploadImage={options.onUploadImage}
          onCancel={options.onCancelComposer}
          onSubmit={async (formattedBody, attachments) => {
            if (!targetMessage) throw new UserFacingProblem(COMMENT_UNSUPPORTED);
            await options.onCommitComment(targetMessage, formattedBody, attachments);
            options.onCancelComposer();
          }}
        />,
      );
      continue;
    }
    const thread = options.threadById.get(id);
    if (!thread) continue;
    const entries: CommentThreadEntry[] = [
      {
        id: thread.root.id,
        ...(thread.root.messageId ? { messageId: thread.root.messageId } : {}),
        author: thread.root.author,
        sentAt: thread.root.sentAt,
        renderedBody: options.renderBody(thread.parsed.content),
        ...(thread.root.attachments?.length ? { attachments: thread.root.attachments } : {}),
      },
      ...thread.replies.map((reply) => ({
        id: reply.id,
        ...(reply.messageId ? { messageId: reply.messageId } : {}),
        author: reply.author,
        sentAt: reply.sentAt,
        renderedBody: options.renderBody(reply.body),
        ...(reply.attachments?.length ? { attachments: reply.attachments } : {}),
      })),
    ];
    nodes.push(
      <InlineCommentThreadCard
        key={thread.id}
        commentId={thread.id}
        status={thread.parsed.status === "resolving" ? "resolving" : "open"}
        entries={entries}
        canEdit={options.canEdit}
        onUploadImage={options.onUploadImage}
        resolveAttachmentUrl={options.resolveAttachmentUrl}
        onInitiateResolve={async () => {
          await options.onInitiateResolveThread(thread);
        }}
        onDismiss={async () => {
          await options.onDismissThread(thread.root, markReductionRequestResolved(thread.root.body));
        }}
        onPromoteToChannel={
          options.onPromoteThreadToChannel
            ? async () => {
                await options.onPromoteThreadToChannel!(thread);
              }
            : undefined
        }
        onReply={
          options.canReply
            ? async (replyBody, attachments) => {
                await options.onCommitComment(thread.root, replyBody, attachments);
              }
            : undefined
        }
      />,
    );
  }
  return nodes.length > 0 ? <>{nodes}</> : null;
}
