"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUp, Check } from "lucide-react";
import { statusInkClass } from "@/components/ui/status-tone";
import { formatRelativeAge } from "./time-display";
import {
  formatReductionRequestBlock,
  markReductionRequestResolved,
  type ParsedReductionRequest,
} from "./reduction-request";
import { CommentBubbleIcon } from "./reduction-request-selection";

const INLINE_PAPER_CARD_CLASS =
  "my-2 rounded-xl bg-card text-foreground shadow-[0_1px_3px_oklch(0.25_0.01_60/0.12),0_1px_2px_oklch(0.25_0.01_60/0.06)] ring-1 ring-border/70";
const INLINE_COMPOSER_WIDTH_CLASS = "w-full max-w-[min(100%,32rem)]";
const INLINE_THREAD_WIDTH_CLASS = "w-full max-w-[min(100%,40rem)] sm:w-fit sm:min-w-[min(100%,18rem)]";
const RESOLVE_BUTTON_CLASS =
  "inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-full px-2 text-[11.5px] font-medium text-muted-foreground transition hover:bg-foreground/8 hover:text-foreground disabled:opacity-45";

function ResolveCommentButton({
  disabled,
  onClick,
}: {
  readonly disabled: boolean;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-action="mark-reduction-resolved"
      disabled={disabled}
      onClick={onClick}
      title="解决并收起此评论"
      aria-label="解决并收起此评论"
      className={RESOLVE_BUTTON_CLASS}
    >
      <Check aria-hidden="true" className="size-3" />
      <span>解决</span>
    </button>
  );
}

/**
 * In-flow paper comment composer injected directly beneath the highlighted
 * paragraph/list item so it occupies real space in the document and never
 * disappears on outside clicks.
 */
export function InlineCommentComposerCard({
  targetMessageId,
  quote,
  onSubmit,
  onCancel,
}: {
  readonly targetMessageId: string;
  readonly quote: string;
  readonly onSubmit: (formattedBody: string) => Promise<void>;
  readonly onCancel: () => void;
}) {
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    cardRef.current?.scrollIntoView({ block: "nearest" });
    inputRef.current?.focus();
  }, []);

  const handleSubmit = async () => {
    const trimmed = text.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const formatted = formatReductionRequestBlock({
        targetMessageId,
        quote,
        content: trimmed,
      });
      await onSubmit(formatted);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "发送评论失败，请重试。");
      setSubmitting(false);
    }
  };

  return (
    <div
      ref={cardRef}
      data-reduction-request-card="composer"
      data-testid="reduction-request-composer"
      onClick={(event) => event.stopPropagation()}
      className={`p-3 ${INLINE_COMPOSER_WIDTH_CLASS} ${INLINE_PAPER_CARD_CLASS}`}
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
          onChange={(event) => {
            setText(event.target.value);
            event.currentTarget.style.height = "auto";
            event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 180)}px`;
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              onCancel();
              return;
            }
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void handleSubmit();
            }
          }}
          placeholder="添加评论…"
          className="min-w-0 flex-1 resize-none bg-transparent text-[16px] leading-[1.55] text-foreground placeholder:text-muted-foreground/70 focus:outline-none md:text-[13.5px]"
        />
      </div>

      {error && (
        <p role="alert" className={statusInkClass("alert", "mt-1 text-[12px]")}>
          {error}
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
          disabled={submitting || !text.trim()}
          onClick={() => void handleSubmit()}
          className="inline-flex cursor-pointer items-center rounded-full bg-foreground px-3.5 py-1 font-medium text-background transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span>{submitting ? "发送中…" : "发送"}</span>
        </button>
      </div>
    </div>
  );
}

export interface CommentThreadEntry {
  readonly id: string;
  readonly author: string;
  readonly sentAt: string;
  readonly renderedBody: ReactNode;
}

/**
 * In-flow paper comment thread card rendered directly beneath the exact
 * paragraph/list item containing the highlighted passage. Occupies real space
 * in the document flow, stays visible until resolved (`✓`), and groups replies
 * inline.
 */
export function InlineCommentThreadCard({
  commentId,
  entries,
  canEdit,
  onResolve,
  onReply,
}: {
  readonly commentId: string;
  readonly entries: readonly CommentThreadEntry[];
  readonly canEdit: boolean;
  readonly onResolve?: () => Promise<void>;
  readonly onReply?: (replyBody: string) => Promise<void>;
}) {
  const [replyText, setReplyText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleResolve = async () => {
    if (!onResolve || resolving) return;
    setResolving(true);
    setError(null);
    try {
      await onResolve();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "操作失败，请重试。");
      setResolving(false);
    }
  };

  const handleReplySubmit = async () => {
    const trimmed = replyText.trim();
    if (!trimmed || !onReply || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onReply(trimmed);
      setReplyText("");
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "回复失败，请重试。");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-reduction-request-card="open"
      data-comment-card-id={commentId}
      data-testid="inline-comment-thread"
      onClick={(event) => event.stopPropagation()}
      className={`overflow-hidden ${INLINE_THREAD_WIDTH_CLASS} ${INLINE_PAPER_CARD_CLASS}`}
    >
      <div className="flex items-start gap-2.5 px-3.5 py-2.5">
        <span className="mt-1 shrink-0 text-foreground/75">
          <CommentBubbleIcon className="size-3.5" />
        </span>
        <div className="min-w-0 flex-1 space-y-2.5 break-words [overflow-wrap:anywhere]">
          {entries.map((entry) => (
            <div key={entry.id} className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className="truncate text-[13px] font-semibold text-foreground">{entry.author}</span>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {formatRelativeAge(entry.sentAt) ?? ""}
                </span>
              </div>
              <div className="mt-0.5 text-[13.5px] leading-[1.55] text-foreground/90 [&_.rich-message]:mt-0 [&_.rich-message]:text-[13.5px] [&_.rich-message]:leading-[1.55]">
                {entry.renderedBody}
              </div>
            </div>
          ))}
        </div>
        {canEdit && onResolve && (
          <ResolveCommentButton disabled={resolving} onClick={() => void handleResolve()} />
        )}
      </div>

      {error && (
        <p role="alert" className={statusInkClass("alert", "px-3.5 pb-1.5 text-[12px]")}>
          {error}
        </p>
      )}

      {canEdit && onReply && (
        <div className="flex items-center gap-1.5 border-t border-border/50 px-3 py-1.5">
          <input
            type="text"
            value={replyText}
            disabled={submitting}
            onChange={(event) => setReplyText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void handleReplySubmit();
              }
            }}
            placeholder="回复…"
            className="min-w-0 flex-1 bg-transparent text-[16px] text-foreground placeholder:text-muted-foreground/70 focus:outline-none md:text-[13px]"
          />
          <button
            type="button"
            data-action="reply-reduction-request"
            disabled={submitting || !replyText.trim()}
            onClick={() => void handleReplySubmit()}
            aria-label="发送回复"
            className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full bg-foreground text-background transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-30"
          >
            <ArrowUp aria-hidden="true" className="size-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Quiet minimal fallback for an open comment whose target passage is outside
 * the currently loaded timeline window or was edited away.
 */
export function ReductionRequestCard({
  parsed,
  rawBody,
  author,
  canEdit,
  presentedContent,
  onJumpToTarget,
  onSaveEdit,
  onReplyHere,
}: {
  readonly parsed: ParsedReductionRequest;
  readonly rawBody: string;
  readonly author: string;
  readonly canEdit: boolean;
  readonly presentedContent: ReactNode;
  readonly onJumpToTarget?: (targetMessageId: string) => void;
  readonly onSaveEdit?: (nextBody: string) => Promise<void>;
  readonly onReplyHere?: () => void;
}) {
  const [saving, setSaving] = useState(false);

  const handleResolve = async () => {
    if (!onSaveEdit || saving) return;
    setSaving(true);
    try {
      await onSaveEdit(markReductionRequestResolved(rawBody));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-reduction-request-card="open"
      className={`px-3.5 py-2.5 ${INLINE_THREAD_WIDTH_CLASS} ${INLINE_PAPER_CARD_CLASS}`}
    >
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
        {canEdit && onSaveEdit && (
          <ResolveCommentButton disabled={saving} onClick={() => void handleResolve()} />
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
