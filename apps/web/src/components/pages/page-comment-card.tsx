"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Reply, Send } from "lucide-react";
import type { PageComment } from "@/lib/pages/page-client";
import { isImeKeyDown } from "@/lib/ime-keydown";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { cn } from "@/lib/utils";
import { actionClass } from "@/components/ui/action-tone";
import { PaperPopover } from "@/components/ui/material-surfaces";
import type { InlineCommentAnchorAlignment } from "@/components/dashboard/inline-comment-anchor-layout";
import { inlineCommentCardChrome, type CommentThreadLocalCursor } from "@/components/dashboard/reduction-request-card";
import {
  CollapsibleCommentBody,
  CommentAuthorMeta,
  CommentBubbleIcon,
  CommentPromoteButton,
  CommentThreadFoldToggle,
  commentAuthorFace,
  useCommentThreadWindow,
} from "@/components/ui/comment-thread-primitives";
import { WORKING_CURSOR_STRIP_CLASS_NAME } from "../dashboard/working-cursor-row";
import { PageCollaborativeCursor } from "./collaborative-cursor";
import { LocalHumanInputCursor } from "./local-human-input-cursor";
import type { PageCommentAwarenessCursor } from "./page-cursor-dom";

export function PageResolvingBadge({
  onForceResolve,
  forceAction,
  forceLabel,
}: {
  onForceResolve?: () => void;
  forceAction?: string;
  forceLabel: string;
}) {
  const zh = useReaderLocale() === "zh";
  return (
    <div className="flex shrink-0 items-center gap-1" data-page-resolve-state="resolving">
      <span className="inline-flex h-6 items-center gap-1 rounded-full bg-foreground/6 px-2 text-[11px] font-medium text-muted-foreground">
        <Loader2 className="size-3 animate-spin" aria-hidden="true" />
        <span>{zh ? "结晶中…" : "Crystallizing…"}</span>
      </span>
      {onForceResolve && (
        <button
          type="button"
          data-action={forceAction}
          onClick={onForceResolve}
          title={zh ? "不等待 AI，直接标记为已解决" : "Mark resolved without waiting for AI"}
          aria-label={forceLabel}
          className="inline-flex size-6 cursor-pointer items-center justify-center rounded-full bg-foreground/6 text-muted-foreground transition hover:bg-foreground/12 hover:text-foreground"
        >
          <Check className="size-3" />
        </button>
      )}
    </div>
  );
}

/**
 * Persisted in-place comment card anchored directly on a Page passage.
 * Reuses shared paper comment primitives with Channel inline comments.
 */
export function PageCommentCard({
  comment,
  focused,
  canResolve,
  resolving: resolvingPending = false,
  promoting = false,
  hasAiResolver = false,
  alignment,
  cursors,
  localCursor,
  onPresenceChange,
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
  resolving?: boolean;
  promoting?: boolean;
  hasAiResolver?: boolean;
  alignment?: InlineCommentAnchorAlignment;
  cursors?: readonly PageCommentAwarenessCursor[];
  localCursor?: CommentThreadLocalCursor;
  onPresenceChange?: (activity: "viewing" | "editing" | null) => void;
  onFocus: (focused: boolean) => void;
  onReply: (commentId: string, body: string) => Promise<void> | void;
  onResolve: (comment: PageComment) => Promise<void> | void;
  onForceResolve?: (commentId: string) => Promise<void> | void;
  onPromote: (comment: PageComment) => Promise<void> | void;
  onOpenPromoted: (conversationId: string) => void;
}) {
  const zh = useReaderLocale() === "zh";
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyDraft, setReplyDraft] = useState("");
  const [submittingReply, setSubmittingReply] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const replyWrapRef = useRef<HTMLDivElement | null>(null);
  const replyInputRef = useRef<HTMLInputElement | null>(null);
  const editingPresenceRef = useRef(false);
  const presenceChangeRef = useRef(onPresenceChange);
  presenceChangeRef.current = onPresenceChange;
  const resolving = comment.status === "resolving";
  const chrome = inlineCommentCardChrome(alignment);
  const allEntries = [
    {
      id: comment.commentId,
      isRoot: true,
      authorKind: comment.authorKind,
      authorId: comment.authorId,
      authorLabel: comment.authorLabel,
      createdAt: comment.createdAt,
      body: comment.body,
    },
    ...comment.replies.map((reply) => ({
      id: reply.id,
      isRoot: false,
      authorKind: reply.authorKind,
      authorId: reply.authorId,
      authorLabel: reply.authorLabel,
      createdAt: reply.createdAt,
      body: reply.body,
    })),
  ];
  const threadWindow = useCommentThreadWindow(allEntries);
  const visibleRoot = threadWindow.visibleEntries.find((entry) => entry.isRoot);
  const visibleReplies = threadWindow.visibleEntries.filter((entry) => !entry.isRoot);

  useEffect(() => {
    return () => {
      if (editingPresenceRef.current) {
        editingPresenceRef.current = false;
        presenceChangeRef.current?.(null);
      }
    };
  }, []);

  const submitReply = async () => {
    const trimmed = replyDraft.trim();
    if (!trimmed || submittingReply) return;
    setSubmittingReply(true);
    try {
      await onReply(comment.commentId, trimmed);
      setReplyDraft("");
      setReplyOpen(false);
      editingPresenceRef.current = false;
      onPresenceChange?.("viewing");
    } finally {
      setSubmittingReply(false);
    }
  };

  const resolveControl = canResolve ? (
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
        disabled={resolvingPending}
        onClick={() => void onResolve(comment)}
        title={hasAiResolver || comment.promotedConversationId
          ? (zh ? "发起解决：让 AI 总结并结晶到页面" : "Start resolving: let AI summarize and crystallize into the page")
          : (zh ? "标记为已解决" : "Mark resolved")}
        aria-label={zh ? "解决评论" : "Resolve comment"}
        className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground opacity-80 transition hover:bg-foreground/10 hover:text-foreground group-hover:opacity-100 disabled:pointer-events-none disabled:opacity-50"
      >
        {resolvingPending ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
      </button>
    )
  ) : null;

  const hasQuote = Boolean(comment.anchor?.quote);
  const hasTopBar = hasQuote || threadWindow.collapsibleCount > 0 || !visibleRoot;

  return (
    <PaperPopover
      ref={cardRef}
      data-testid="page-comment-card"
      data-comment-id={comment.commentId}
      data-comment-status={comment.status}
      {...chrome.dataAttrs}
      style={chrome.style}
      onMouseDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        if (!editingPresenceRef.current) onPresenceChange?.("viewing");
      }}
      onMouseEnter={() => onFocus(true)}
      onMouseLeave={() => onFocus(false)}
      className={cn(
        "page-comment-card group text-left transition-[box-shadow,ring-color]",
        chrome.className,
        focused && "ring-1 ring-[#f2b632]/70",
      )}
    >
      {chrome.pointerNode}
      {hasTopBar && (
        <div
          data-comment-header-bar="true"
          className="mb-2 flex items-center justify-between gap-2 border-b border-foreground/[0.07] pb-1.5"
        >
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <span className="grid size-4 shrink-0 place-items-center text-[#f2b632]">
              <CommentBubbleIcon className="page-comment-icon h-[12px] w-[14px]" />
            </span>
            {hasQuote ? (
              <p className="min-w-0 truncate text-[11.5px] leading-4 text-muted-foreground">
                “{comment.anchor?.quote}”
              </p>
            ) : (
              <CommentThreadFoldToggle
                expanded={threadWindow.expanded}
                hiddenCount={threadWindow.hiddenCount}
                collapsibleCount={threadWindow.collapsibleCount}
                onToggle={() => threadWindow.setExpanded((prev) => !prev)}
              />
            )}
          </div>
          {resolveControl}
        </div>
      )}

      <div className="min-w-0 space-y-2.5 break-words [overflow-wrap:anywhere]">
        {hasQuote && threadWindow.collapsibleCount > 0 && (
          <div>
            <CommentThreadFoldToggle
              expanded={threadWindow.expanded}
              hiddenCount={threadWindow.hiddenCount}
              collapsibleCount={threadWindow.collapsibleCount}
              onToggle={() => threadWindow.setExpanded((prev) => !prev)}
            />
          </div>
        )}

        {visibleRoot && (
          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                {!hasTopBar && (
                  <span className="grid size-4 shrink-0 place-items-center text-[#f2b632]">
                    <CommentBubbleIcon className="page-comment-icon h-[12px] w-[14px]" />
                  </span>
                )}
                <CommentAuthorMeta
                  author={comment.authorLabel}
                  face={commentAuthorFace(comment)}
                  timestamp={comment.createdAt}
                  authorClassName="text-[12.5px]"
                />
              </div>
              {!hasTopBar ? resolveControl : null}
            </div>
            <CollapsibleCommentBody
              contentKey={comment.body}
              className="mt-1.5 text-[13.5px] leading-[1.6] text-foreground/90"
            >
              <p className="whitespace-pre-wrap break-words">{comment.body}</p>
            </CollapsibleCommentBody>
          </div>
        )}

        {visibleReplies.map((reply, index) => (
          <div
            key={reply.id}
            data-testid="page-comment-reply"
            className={cn(
              "min-w-0 text-[13px] leading-[1.55]",
              (visibleRoot || index > 0) && "border-t border-foreground/[0.06] pt-2.5",
            )}
          >
            <CommentAuthorMeta
              author={reply.authorLabel}
              face={commentAuthorFace(reply)}
              timestamp={reply.createdAt}
              authorClassName="text-[12.5px]"
            />
            <CollapsibleCommentBody contentKey={reply.body} className="mt-1.5 text-foreground/90">
              <p className="whitespace-pre-wrap break-words">{reply.body}</p>
            </CollapsibleCommentBody>
          </div>
        ))}
      </div>

      {cursors && cursors.length > 0 && (
        <div
          data-comment-cursors={comment.commentId}
          data-working-cursor-strip="true"
          className={WORKING_CURSOR_STRIP_CLASS_NAME}
        >
          {cursors.map((cursor) => (
            <PageCollaborativeCursor
              key={cursor.actorKey}
              actorKey={cursor.actorKey}
              blockId={comment.commentId}
              color={cursor.color}
              actorKind={cursor.actorKind}
              label={cursor.label}
              statusText={cursor.statusText}
              face={cursor.face}
              live={cursor.live}
              parked={!cursor.live}
              className="ml-0!"
            />
          ))}
        </div>
      )}

      {replyOpen && (
        <div
          ref={replyWrapRef}
          className="relative mt-2 flex items-center gap-1.5 rounded-lg bg-background/80 px-2 py-1 ring-1 ring-border/60"
        >
          <input
            ref={replyInputRef}
            type="text"
            autoFocus
            value={replyDraft}
            disabled={submittingReply}
            aria-label={zh ? "回复评论" : "Reply to comment"}
            placeholder={zh ? "写下回复…" : "Write a reply…"}
            className="min-w-0 flex-1 bg-transparent text-[12.5px] text-foreground caret-current placeholder:text-muted-foreground focus:outline-none"
            onFocus={() => {
              editingPresenceRef.current = true;
              onPresenceChange?.("editing");
            }}
            onBlur={(event) => {
              editingPresenceRef.current = false;
              const stayedInsideCard = Boolean(
                event.relatedTarget instanceof Node && cardRef.current?.contains(event.relatedTarget),
              );
              onPresenceChange?.(stayedInsideCard ? "viewing" : null);
            }}
            onChange={(event) => {
              setReplyDraft(event.target.value);
              editingPresenceRef.current = true;
              onPresenceChange?.("editing");
            }}
            onKeyDown={(event) => {
              if (isImeKeyDown(event.nativeEvent)) return;
              if (event.key === "Escape") {
                event.preventDefault();
                setReplyOpen(false);
                editingPresenceRef.current = false;
                onPresenceChange?.("viewing");
              } else if (event.key === "Enter") {
                event.preventDefault();
                void submitReply();
              }
            }}
          />
          {localCursor && (
            <LocalHumanInputCursor
              inputRef={replyInputRef}
              containerRef={replyWrapRef}
              label={localCursor.label}
              color={localCursor.color}
              face={localCursor.face}
              editable={!submittingReply}
              statusText={zh ? "正在写" : "Writing"}
            />
          )}
          <button
            type="button"
            data-action="submit-page-comment-reply"
            disabled={submittingReply || !replyDraft.trim()}
            onClick={() => void submitReply()}
            aria-label={zh ? "发送回复" : "Send reply"}
            className={actionClass({ variant: "primary", size: "icon-sm" }, "cursor-pointer")}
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
          <span>{zh ? "回复" : "Reply"}</span>
        </button>
        <CommentPromoteButton
          promoted={Boolean(comment.promotedConversationId)}
          busy={promoting}
          dataAction="promote-page-comment"
          openDataAction="open-promoted-page-comment"
          onPromote={() => void onPromote(comment)}
          onOpenPromoted={comment.promotedConversationId ? () => onOpenPromoted(comment.promotedConversationId!) : undefined}
          usePlusIcon
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-muted-foreground transition-colors hover:bg-foreground/8 hover:text-foreground disabled:opacity-50"
        />
      </div>
    </PaperPopover>
  );
}
