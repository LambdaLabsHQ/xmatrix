"use client";

import { useState } from "react";
import { ArrowUpRight, Check, Loader2, MessageSquarePlus, Reply, Send } from "lucide-react";
import type { PageComment } from "@/lib/pages/page-client";
import { formatRelativeAge } from "@/components/dashboard/time-display";
import { cn } from "@/lib/utils";
import { actionClass } from "@/components/ui/action-tone";

function CommentPinIcon() {
  return (
    <svg className="page-comment-icon flex-none fill-[#f2b632]" width="15" height="13" viewBox="0 0 34 30" aria-hidden="true">
      <path d="M6 2h22a4 4 0 0 1 4 4v13a4 4 0 0 1-4 4H14l-6 5v-5H6a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z" />
    </svg>
  );
}

export function PageResolvingBadge({
  onForceResolve,
  forceAction,
  forceLabel,
}: {
  onForceResolve?: () => void;
  forceAction?: string;
  forceLabel: string;
}) {
  return (
    <div className="absolute top-2 right-2 flex items-center gap-1" data-page-resolve-state="resolving">
      <span className="inline-flex h-6 items-center gap-1 rounded-full bg-card/95 px-2 text-[11px] font-medium text-muted-foreground shadow-xs ring-1 ring-border/60">
        <Loader2 className="size-3 animate-spin" aria-hidden="true" />
        <span>结晶中…</span>
      </span>
      {onForceResolve && (
        <button
          type="button"
          data-action={forceAction}
          onClick={onForceResolve}
          title="不等待 AI，直接标记为已解决"
          aria-label={forceLabel}
          className="inline-flex size-6 items-center justify-center rounded-full bg-card/95 text-muted-foreground shadow-xs ring-1 ring-border/60 hover:bg-foreground/10 hover:text-foreground"
        >
          <Check className="size-3" />
        </button>
      )}
    </div>
  );
}

/**
 * Persisted in-place comment card anchored directly on a Page passage.
 * Supports threaded in-place replies, direct or AI-assisted resolution, and explicit
 * promotion into a full Channel ("拆出频道") when deeper multi-turn work is needed.
 */
export function PageCommentCard({
  comment,
  focused,
  canResolve,
  promoting = false,
  hasAiResolver = false,
  onFocus,
  onReply,
  onResolve,
  onForceResolve,
  onPromote,
  onOpenPromoted,
}: {
  comment: PageComment;
  focused: boolean;
  canResolve: boolean;
  promoting?: boolean;
  hasAiResolver?: boolean;
  onFocus: (focused: boolean) => void;
  onReply: (commentId: string, body: string) => Promise<void> | void;
  onResolve: (comment: PageComment) => Promise<void> | void;
  onForceResolve?: (commentId: string) => Promise<void> | void;
  onPromote: (comment: PageComment) => Promise<void> | void;
  onOpenPromoted: (conversationId: string) => void;
}) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyDraft, setReplyDraft] = useState("");
  const [submittingReply, setSubmittingReply] = useState(false);
  const resolving = comment.status === "resolving";

  const submitReply = async () => {
    const trimmed = replyDraft.trim();
    if (!trimmed || submittingReply) return;
    setSubmittingReply(true);
    try {
      await onReply(comment.commentId, trimmed);
      setReplyDraft("");
      setReplyOpen(false);
    } finally {
      setSubmittingReply(false);
    }
  };

  return (
    <div
      data-testid="page-comment-card"
      data-comment-id={comment.commentId}
      data-comment-status={comment.status}
      onMouseEnter={() => onFocus(true)}
      onMouseLeave={() => onFocus(false)}
      className={cn(
        "page-comment-card group relative rounded-xl px-3 py-2.5 text-left transition-[background-color,box-shadow]",
        focused
          ? "bg-card shadow-[0_1px_2px_oklch(0.3_0.02_60/0.18),0_1px_3px_1px_oklch(0.3_0.02_60/0.1)]"
          : "bg-[color-mix(in_oklab,var(--foreground)_5%,transparent)] hover:bg-[color-mix(in_oklab,var(--foreground)_8%,transparent)]",
      )}
    >
      <div className="flex items-start gap-2 pr-7">
        <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center">
          <CommentPinIcon />
        </span>
        <div className="min-w-0 flex-1">
          {comment.anchor?.quote && (
            <p className="truncate text-[11.5px] leading-4 text-muted-foreground">
              “{comment.anchor.quote}”
            </p>
          )}
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className="truncate text-[12.5px] font-semibold text-foreground">{comment.authorLabel}</span>
            <span className="shrink-0 text-[11px] text-muted-foreground">{formatRelativeAge(comment.createdAt) ?? ""}</span>
          </div>
          <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-[1.45] text-foreground/90">
            {comment.body}
          </p>
        </div>
      </div>

      {canResolve && (
        resolving ? (
          <PageResolvingBadge
            {...(onForceResolve ? { onForceResolve: () => void onForceResolve(comment.commentId) } : {})}
            forceAction="force-resolve-page-comment"
            forceLabel="Mark comment resolved directly"
          />
        ) : (
          <button
            type="button"
            data-action="resolve-page-comment"
            onClick={() => void onResolve(comment)}
            title={hasAiResolver || comment.promotedConversationId ? "发起解决：让 AI 总结并结晶到页面" : "标记为已解决"}
            aria-label="Resolve comment"
            className="absolute top-2 right-2 inline-flex size-6 items-center justify-center rounded-full text-muted-foreground opacity-80 transition-opacity hover:bg-foreground/10 hover:text-foreground group-hover:opacity-100"
          >
            <Check className="size-3.5" />
          </button>
        )
      )}

      {comment.replies.length > 0 && (
        <div className="mt-2 space-y-1.5 border-l-2 border-border/60 pl-2.5">
          {comment.replies.map((reply) => (
            <div key={reply.id} data-testid="page-comment-reply" className="text-[12.5px] leading-[1.4]">
              <div className="flex items-baseline gap-1.5">
                <span className="font-semibold text-foreground">{reply.authorLabel}</span>
                <span className="text-[11px] text-muted-foreground">{formatRelativeAge(reply.createdAt) ?? ""}</span>
              </div>
              <p className="whitespace-pre-wrap break-words text-foreground/85">{reply.body}</p>
            </div>
          ))}
        </div>
      )}

      {replyOpen && (
        <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-background/80 px-2 py-1 ring-1 ring-border/60">
          <input
            type="text"
            autoFocus
            value={replyDraft}
            disabled={submittingReply}
            aria-label="Reply to comment"
            placeholder="写下回复…"
            className="min-w-0 flex-1 bg-transparent text-[12.5px] text-foreground placeholder:text-muted-foreground focus:outline-none"
            onChange={(event) => setReplyDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === "Escape") {
                event.preventDefault();
                setReplyOpen(false);
              } else if (event.key === "Enter") {
                event.preventDefault();
                void submitReply();
              }
            }}
          />
          <button
            type="button"
            data-action="submit-page-comment-reply"
            disabled={submittingReply || !replyDraft.trim()}
            onClick={() => void submitReply()}
            aria-label="Send reply"
            className={actionClass({ variant: "primary", size: "icon-sm" }, "rounded-full")}
          >
            <Send className="size-3" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-1.5 pt-0.5 text-[11.5px]">
        <button
          type="button"
          data-action="reply-page-comment"
          onClick={() => setReplyOpen((open) => !open)}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-muted-foreground transition-colors hover:bg-foreground/8 hover:text-foreground"
        >
          <Reply className="size-3" aria-hidden="true" />
          <span>回复</span>
        </button>
        {comment.promotedConversationId ? (
          <button
            type="button"
            data-action="open-promoted-page-comment"
            onClick={() => onOpenPromoted(comment.promotedConversationId!)}
            className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-1.5 py-0.5 font-medium text-primary transition-colors hover:bg-primary/15"
          >
            <ArrowUpRight className="size-3" aria-hidden="true" />
            <span>查看拆出的频道</span>
          </button>
        ) : (
          <button
            type="button"
            data-action="promote-page-comment"
            disabled={promoting}
            onClick={() => void onPromote(comment)}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-muted-foreground transition-colors hover:bg-foreground/8 hover:text-foreground disabled:opacity-50"
          >
            {promoting ? <Loader2 className="size-3 animate-spin" aria-hidden="true" /> : <MessageSquarePlus className="size-3" aria-hidden="true" />}
            <span>拆出频道</span>
          </button>
        )}
      </div>
    </div>
  );
}
