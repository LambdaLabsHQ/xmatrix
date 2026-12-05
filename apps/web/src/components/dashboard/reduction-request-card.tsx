"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { ArrowUp, Check, X } from "lucide-react";
import { statusInkClass } from "@/components/ui/status-tone";
import { formatRelativeAge } from "./time-display";
import {
  computeAnchoredPopoverPosition,
  formatReductionRequestBlock,
  markReductionRequestResolved,
  type AnchoredPopoverPosition,
  type ParsedReductionRequest,
} from "./reduction-request";
import {
  CommentBubbleIcon,
  subscribeViewportLayoutEvents,
  type PassageAnchorRect,
} from "./reduction-request-selection";

const POPOVER_PAPER_CLASS =
  "rounded-xl bg-card text-foreground shadow-[0_2px_12px_oklch(0.25_0.01_60/0.16),0_1px_3px_oklch(0.25_0.01_60/0.08)] ring-1 ring-border/70";
const ICON_ACTION_CLASS =
  "inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition hover:bg-foreground/8 hover:text-foreground disabled:opacity-45";

function findAnchorSpanRect(
  container: HTMLElement | null,
  commentId: string,
  fallbackRect?: PassageAnchorRect,
): PassageAnchorRect | null {
  if (container) {
    const escaped = typeof CSS !== "undefined" && typeof CSS.escape === "function"
      ? CSS.escape(commentId)
      : commentId.replace(/["\\]/gu, "\\$&");
    const spans = container.querySelectorAll<HTMLElement>(`[data-comment-id="${escaped}"]`);
    if (spans.length > 0) {
      let left = Number.POSITIVE_INFINITY;
      let top = Number.POSITIVE_INFINITY;
      let right = Number.NEGATIVE_INFINITY;
      let bottom = Number.NEGATIVE_INFINITY;
      for (const span of spans) {
        const rect = span.getBoundingClientRect();
        if (rect.width <= 0 && rect.height <= 0) continue;
        left = Math.min(left, rect.left);
        top = Math.min(top, rect.top);
        right = Math.max(right, rect.right);
        bottom = Math.max(bottom, rect.bottom);
      }
      if (Number.isFinite(left) && Number.isFinite(top)) {
        return { left, top, bottom, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
      }
    }
  }
  return fallbackRect ?? null;
}

/**
 * Keeps a floating comment composer or thread card pinned directly to its
 * highlighted passage span across scrolling, resizing, and mobile keyboards,
 * closing cleanly on Escape or outside clicks.
 */
function useAnchoredCommentPopover(options: {
  readonly containerRef: RefObject<HTMLElement | null>;
  readonly commentId: string;
  readonly fallbackRect?: PassageAnchorRect;
  readonly estimatedHeight: number;
  readonly onClose: () => void;
}) {
  const { containerRef, commentId, fallbackRect, estimatedHeight, onClose } = options;
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = useState<AnchoredPopoverPosition | null>(null);

  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    let frameId = 0;
    const sync = () => {
      frameId = 0;
      const rect = findAnchorSpanRect(containerRef.current, commentId, fallbackRect);
      if (!rect) return;
      const vv = window.visualViewport;
      setPosition(
        computeAnchoredPopoverPosition({
          anchorRect: rect,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          ...(vv ? { visualViewportHeight: vv.height, visualViewportOffsetTop: vv.offsetTop } : {}),
          estimatedHeight,
        }),
      );
    };
    const schedule = () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(sync);
    };
    sync();
    // Run one extra frame in case the highlighted span mounts right after state commit.
    frameId = window.requestAnimationFrame(sync);
    const unsubViewport = subscribeViewportLayoutEvents(schedule);
    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      unsubViewport();
    };
  }, [commentId, containerRef, estimatedHeight, fallbackRect]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (target.closest("[data-reduction-request-card], [data-reduction-anchor], [data-comment-line-marker]")) {
        return;
      }
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  return { popoverRef, position };
}

function AnchoredPaperPopoverPortal({
  popoverRef,
  position,
  kind,
  testId,
  className,
  children,
}: {
  readonly popoverRef: RefObject<HTMLDivElement | null>;
  readonly position: AnchoredPopoverPosition | null;
  readonly kind: "composer" | "open";
  readonly testId: string;
  readonly className: string;
  readonly children: ReactNode;
}) {
  if (!position || typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={popoverRef}
      data-reduction-request-card={kind}
      data-testid={testId}
      style={{
        position: "fixed",
        left: `${position.left}px`,
        top: `${position.top}px`,
        width: `${position.width}px`,
        transform: position.placeAbove ? "translateY(-100%)" : undefined,
      }}
      className={`z-50 ${POPOVER_PAPER_CLASS} ${className}`}
    >
      {children}
    </div>,
    document.body,
  );
}

/**
 * Clean white-paper comment composer anchored directly to the selected words.
 */
export function AnchoredCommentComposerPopover({
  containerRef,
  targetMessageId,
  quote,
  anchorRect,
  onSubmit,
  onCancel,
}: {
  readonly containerRef: RefObject<HTMLElement | null>;
  readonly targetMessageId: string;
  readonly quote: string;
  readonly anchorRect: PassageAnchorRect;
  readonly onSubmit: (formattedBody: string) => Promise<void>;
  readonly onCancel: () => void;
}) {
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const { popoverRef, position } = useAnchoredCommentPopover({
    containerRef,
    commentId: "__draft__",
    fallbackRect: anchorRect,
    estimatedHeight: 152,
    onClose: onCancel,
  });

  useEffect(() => {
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
    <AnchoredPaperPopoverPortal
      popoverRef={popoverRef}
      position={position}
      kind="composer"
      testId="reduction-request-composer"
      className="p-3"
    >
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
        className="w-full resize-none bg-transparent text-[16px] leading-[1.55] text-foreground placeholder:text-muted-foreground/70 focus:outline-none md:text-[13.5px]"
      />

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
    </AnchoredPaperPopoverPortal>
  );
}

export interface CommentThreadEntry {
  readonly id: string;
  readonly author: string;
  readonly sentAt: string;
  readonly renderedBody: ReactNode;
}

/**
 * Clean white-paper comment thread card anchored directly beneath the
 * highlighted words, showing the comment and its grouped replies with a single
 * resolve checkmark and an inline reply field.
 */
export function AnchoredCommentThreadPopover({
  containerRef,
  commentId,
  entries,
  canEdit,
  onResolve,
  onReply,
  onClose,
}: {
  readonly containerRef: RefObject<HTMLElement | null>;
  readonly commentId: string;
  readonly entries: readonly CommentThreadEntry[];
  readonly canEdit: boolean;
  readonly onResolve?: () => Promise<void>;
  readonly onReply?: (replyBody: string) => Promise<void>;
  readonly onClose: () => void;
}) {
  const [replyText, setReplyText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { popoverRef, position } = useAnchoredCommentPopover({
    containerRef,
    commentId,
    estimatedHeight: 240,
    onClose,
  });

  const handleResolve = async () => {
    if (!onResolve || resolving) return;
    setResolving(true);
    setError(null);
    try {
      await onResolve();
      onClose();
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
    <AnchoredPaperPopoverPortal
      popoverRef={popoverRef}
      position={position}
      kind="open"
      testId="anchored-comment-thread"
      className="overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 px-3.5 pt-2.5 pb-1.5">
        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-foreground/75">
          <CommentBubbleIcon className="size-3.5" />
          {entries.length > 1 && <span className="tabular-nums text-muted-foreground">{entries.length}</span>}
        </span>
        <div className="flex items-center gap-0.5">
          {canEdit && onResolve && (
            <button
              type="button"
              data-action="mark-reduction-resolved"
              disabled={resolving}
              onClick={() => void handleResolve()}
              title="解决"
              aria-label="解决评论"
              className={ICON_ACTION_CLASS}
            >
              <Check aria-hidden="true" className="size-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title="关闭"
            aria-label="关闭评论"
            className={ICON_ACTION_CLASS}
          >
            <X aria-hidden="true" className="size-3.5" />
          </button>
        </div>
      </div>

      <div className="max-h-[min(18rem,42dvh)] space-y-3 overflow-y-auto px-3.5 py-2">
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

      {error && (
        <p role="alert" className={statusInkClass("alert", "px-3.5 pb-1.5 text-[12px]")}>
          {error}
        </p>
      )}

      {canEdit && onReply && (
        <div className="flex items-center gap-1.5 border-t border-border/50 px-3 py-2">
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
    </AnchoredPaperPopoverPortal>
  );
}

interface LineMarkerItem {
  readonly commentId: string;
  readonly top: number;
  readonly count: number;
}

/**
 * Places a quiet gold comment bubble right beside the exact line containing each
 * highlighted passage inside a message, so readers can spot and open comments
 * without looking away from the text.
 */
export function InlineCommentLineMarkers({
  bodyRef,
  comments,
  activeCommentId,
  onOpenComment,
}: {
  readonly bodyRef: RefObject<HTMLDivElement | null>;
  readonly comments: readonly { readonly id: string; readonly count: number }[];
  readonly activeCommentId: string | null;
  readonly onOpenComment: (commentId: string) => void;
}) {
  const [markers, setMarkers] = useState<readonly LineMarkerItem[]>([]);

  useLayoutEffect(() => {
    const root = bodyRef.current;
    if (!root || comments.length === 0) {
      setMarkers([]);
      return;
    }
    let frameId = 0;
    const measure = () => {
      frameId = 0;
      const rootRect = root.getBoundingClientRect();
      const next: LineMarkerItem[] = [];
      let lastTop = -24;
      for (const item of comments) {
        const escaped = typeof CSS !== "undefined" && typeof CSS.escape === "function"
          ? CSS.escape(item.id)
          : item.id.replace(/["\\]/gu, "\\$&");
        const span = root.querySelector<HTMLElement>(`[data-comment-id="${escaped}"]`);
        if (!span) continue;
        const rect = span.getBoundingClientRect();
        const rawTop = Math.max(0, Math.round(rect.top - rootRect.top));
        const top = Math.max(rawTop, lastTop + 24);
        lastTop = top;
        next.push({ commentId: item.id, top, count: item.count });
      }
      setMarkers(next);
    };
    const schedule = () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(measure);
    };
    measure();
    const observer = new ResizeObserver(schedule);
    observer.observe(root);
    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      observer.disconnect();
    };
  }, [bodyRef, comments]);

  if (markers.length === 0) return null;

  return (
    <>
      {markers.map((marker) => {
        const active = marker.commentId === activeCommentId;
        return (
          <button
            key={marker.commentId}
            type="button"
            data-comment-line-marker={marker.commentId}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onOpenComment(marker.commentId);
            }}
            style={{ top: `${marker.top}px` }}
            title="查看评论"
            aria-label="查看评论"
            className={`absolute -right-1 hidden h-5 cursor-pointer items-center gap-0.5 rounded-full px-1.5 text-[11px] font-medium transition md:inline-flex md:-right-7 ${
              active
                ? "bg-foreground/10 text-foreground"
                : "text-muted-foreground hover:bg-foreground/8 hover:text-foreground"
            }`}
          >
            <CommentBubbleIcon className="size-3" />
            {marker.count > 1 && <span className="tabular-nums">{marker.count}</span>}
          </button>
        );
      })}
    </>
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
      className={`my-1 px-3.5 py-2.5 ${POPOVER_PAPER_CLASS}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 text-[12px] text-muted-foreground">
          <CommentBubbleIcon className="size-3.5" />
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
          <button
            type="button"
            data-action="mark-reduction-resolved"
            disabled={saving}
            onClick={() => void handleResolve()}
            title="解决"
            aria-label="解决评论"
            className={ICON_ACTION_CLASS}
          >
            <Check aria-hidden="true" className="size-3.5" />
          </button>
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
