"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Check, ChevronDown, ChevronUp, Loader2, MessageSquarePlus } from "lucide-react";
import { commentThreadVisibleWindow } from "@xmatrix/core-mbt";
import type { FaceOf } from "@xmatrix/protocol";
import { Face } from "@/components/dashboard/face";
import { formatRelativeAge } from "@/components/dashboard/time-display";
import { useAuth } from "@/lib/auth-context";
import { useReaderLocale } from "@/lib/onboarding-locale";

export const COMMENT_PILL_BUTTON_CLASS =
  "inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-full px-2 text-[11.5px] font-medium text-muted-foreground transition hover:bg-foreground/8 hover:text-foreground disabled:opacity-45";

/** Maximum number of latest entries shown by default in a collapsed inline comment thread. */
export const INLINE_COMMENT_DEFAULT_VISIBLE_ENTRIES = 2;

/**
 * Computes the Z3-verified visible slice of entries for an inline comment thread
 * (defaulting to the last 2 entries when collapsed so long threads never bloat the page).
 */
export function useCommentThreadWindow<T>(entries: readonly T[], maxCollapsed = INLINE_COMMENT_DEFAULT_VISIBLE_ENTRIES) {
  const [expanded, setExpanded] = useState(false);
  const window = commentThreadVisibleWindow({
    totalEntries: entries.length,
    maxCollapsed,
    expanded,
  });
  const visibleEntries = entries.slice(window.visibleStart, window.visibleStart + window.visibleCount);
  const collapsibleCount = Math.max(0, entries.length - maxCollapsed);
  return {
    expanded,
    setExpanded,
    visibleEntries,
    hiddenCount: window.hiddenCount,
    collapsibleCount,
  };
}

/** Compact toggle shown above the last 2 visible entries when earlier comments are folded. */
export function CommentThreadFoldToggle({
  expanded,
  hiddenCount,
  collapsibleCount,
  onToggle,
}: {
  readonly expanded: boolean;
  readonly hiddenCount: number;
  readonly collapsibleCount: number;
  readonly onToggle: () => void;
}) {
  const zh = useReaderLocale() === "zh";
  if (collapsibleCount <= 0) return null;
  return (
    <button
      type="button"
      data-action={expanded ? "collapse-comment-thread" : "expand-comment-thread"}
      data-hidden-count={hiddenCount}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      className="-ml-1 inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-foreground/6 hover:text-foreground"
    >
      {expanded ? (
        <>
          <ChevronUp className="size-3" aria-hidden="true" />
          <span>{zh ? `收起更早 ${collapsibleCount} 条评论` : `Hide ${collapsibleCount} earlier ${collapsibleCount === 1 ? "comment" : "comments"}`}</span>
        </>
      ) : (
        <>
          <ChevronDown className="size-3" aria-hidden="true" />
          <span>{zh ? `展开更早 ${hiddenCount} 条评论` : `Show ${hiddenCount} earlier ${hiddenCount === 1 ? "comment" : "comments"}`}</span>
        </>
      )}
    </button>
  );
}

/**
 * Vertically clamps a single comment entry to ~4 visual lines by default so
 * verbose comments never take over the document viewport. Only shows an inline
 * "展开全文 / 收起" toggle when the rendered body genuinely overflows.
 */
export function CollapsibleCommentBody({
  children,
  className = "",
  contentKey,
  cursors,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly contentKey?: string | number;
  readonly cursors?: ReactNode;
}) {
  const zh = useReaderLocale() === "zh";
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el || expanded) return;
    const measure = () => {
      const next = el.scrollHeight > el.clientHeight + 3;
      setOverflows((prev) => (prev === next ? prev : next));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [expanded, contentKey]);

  // Keep the caret outside the measured text. A clipped descendant still has
  // its unfolded coordinates and adding a cursor line can itself trigger a fold.
  const clamped = !expanded && overflows;
  return (
    <div className={className}>
      <div className="relative">
        <div
          ref={contentRef}
          data-comment-body-clamped={clamped ? "true" : "false"}
          className={
            expanded
              ? undefined
              : clamped
                ? "max-h-[6.4em] overflow-hidden [-webkit-mask-image:linear-gradient(to_bottom,black_calc(100%-1.5rem),transparent_100%)] [mask-image:linear-gradient(to_bottom,black_calc(100%-1.5rem),transparent_100%)]"
                : "max-h-[6.4em] overflow-hidden"
          }
        >
          {children}
        </div>
        {!clamped && cursors}
      </div>
      {(overflows || expanded) && (
        <button
          type="button"
          data-action={expanded ? "collapse-comment-entry" : "expand-comment-entry"}
          onClick={(event) => {
            event.stopPropagation();
            setExpanded((prev) => !prev);
          }}
          className="mt-0.5 inline-flex cursor-pointer items-center gap-0.5 text-[11.5px] font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <span>{expanded ? (zh ? "收起" : "Show less") : (zh ? "展开全文" : "Show more")}</span>
        </button>
      )}
      {clamped && cursors && <span className="ml-2">{cursors}</span>}
    </div>
  );
}

/** Unified speech-bubble icon shared across Channel and Page comment surfaces. */
export function CommentBubbleIcon({ className = "size-3.5" }: { readonly className?: string }) {
  return (
    <svg className={`flex-none fill-current ${className}`} viewBox="0 0 34 30" aria-hidden="true">
      <path d="M6 2h22a4 4 0 0 1 4 4v13a4 4 0 0 1-4 4H14l-6 5v-5H6a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z" />
    </svg>
  );
}

/** Builds a collaborator `FaceOf` for comment roots/replies lacking a precomputed `TimelineItem.face`. */
export function commentAuthorFace(input: {
  readonly authorKind?: string;
  readonly authorId?: string;
  readonly authorLabel: string;
}): FaceOf {
  const name = input.authorLabel.trim() || "Unknown";
  if (input.authorKind === "agent") {
    const base = name.split(":")[0]?.trim().toLowerCase();
    return {
      kind: "agent",
      ...(input.authorId ? { id: input.authorId } : {}),
      ...(base ? { harness: base } : {}),
      name,
    };
  }
  const cleanUserId = input.authorId?.replace(/^user:/u, "").trim() || name;
  return {
    kind: "user",
    id: cleanUserId,
    name,
  };
}

/** Returns the signed-in user's `FaceOf` for inline comment composer avatars. */
export function useViewerCommentFace(): FaceOf | null {
  const { user } = useAuth();
  if (!user) return null;
  return {
    kind: "user",
    id: user.id,
    name: user.name?.trim() || user.email?.split("@")[0]?.trim() || "You",
  };
}

/** Shared collaborator avatar + author + relative timestamp header for comment roots and replies. */
export function CommentAuthorMeta({
  author,
  face,
  timestamp,
  authorClassName = "text-[13px]",
}: {
  readonly author: string;
  readonly face?: FaceOf;
  readonly timestamp?: string;
  readonly authorClassName?: string;
}) {
  const resolvedFace = face ?? commentAuthorFace({ authorLabel: author });
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <Face of={resolvedFace} size="xs" shape="circle" className="shrink-0" />
      <span className={`truncate font-semibold text-foreground ${authorClassName}`}>{author}</span>
      <span className="shrink-0 text-[11px] text-muted-foreground">
        {timestamp ? (formatRelativeAge(timestamp) ?? "") : ""}
      </span>
    </div>
  );
}

/** Shared async busy/error guard for comment card actions (resolve, dismiss, promote). */
export function useCommentActionRunner() {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (key: string, fn: () => Promise<void>, fallbackMessage: string) => {
    if (busyAction) return;
    setBusyAction(key);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : fallbackMessage);
    } finally {
      setBusyAction(null);
    }
  };

  return { busyAction, error, setError, run };
}

/** Shared Resolve / Resolving ("Crystallizing…") / Direct Dismiss controls for Channel & Page comments. */
export function CommentResolveControls({
  status,
  busy,
  onInitiateResolve,
  onDismiss,
  resolveTitle,
  dismissTitle,
  resolvingLabel,
  dismissLabel,
}: {
  readonly status: "open" | "resolving";
  readonly busy: boolean;
  readonly onInitiateResolve?: () => void;
  readonly onDismiss?: () => void;
  readonly resolveTitle?: string;
  readonly dismissTitle?: string;
  readonly resolvingLabel?: string;
  readonly dismissLabel?: string;
}) {
  const zh = useReaderLocale() === "zh";
  const effectiveResolveTitle = resolveTitle ?? (zh ? "发起解决：让 AI 总结并结晶到页面" : "Start resolving: let AI summarize and crystallize into the page");
  const effectiveDismissTitle = dismissTitle ?? (zh ? "不等待 AI，直接标记为已解决并收起" : "Mark resolved and dismiss without waiting for AI");
  const effectiveResolvingLabel = resolvingLabel ?? (zh ? "AI 结晶中…" : "Crystallizing…");
  const effectiveDismissLabel = dismissLabel ?? (zh ? "直接收起" : "Dismiss now");
  if (status === "resolving") {
    return (
      <div className="flex shrink-0 items-center gap-1" data-comment-resolve-state="resolving">
        <span className="inline-flex h-6 items-center gap-1 rounded-full bg-foreground/6 px-2 text-[11.5px] font-medium text-muted-foreground">
          <Loader2 aria-hidden="true" className="size-3 animate-spin" />
          <span>{effectiveResolvingLabel}</span>
        </span>
        {onDismiss && (
          <button
            type="button"
            data-action="mark-reduction-resolved"
            disabled={busy}
            onClick={onDismiss}
            title={effectiveDismissTitle}
            aria-label={effectiveDismissTitle}
            className={COMMENT_PILL_BUTTON_CLASS}
          >
            <span>{effectiveDismissLabel}</span>
          </button>
        )}
      </div>
    );
  }
  if (!onInitiateResolve) return null;
  return (
    <button
      type="button"
      data-action="initiate-reduction-resolve"
      disabled={busy}
      onClick={onInitiateResolve}
      title={effectiveResolveTitle}
      aria-label={effectiveResolveTitle}
      className={COMMENT_PILL_BUTTON_CLASS}
    >
      {busy ? <Loader2 aria-hidden="true" className="size-3 animate-spin" /> : <Check aria-hidden="true" className="size-3" />}
      <span>{busy ? (zh ? "发起中…" : "Starting…") : (zh ? "解决" : "Resolve")}</span>
    </button>
  );
}

/** Shared explicit "Turn into channel" action across Channel and Page comments. */
export function CommentPromoteButton({
  promoted,
  busy = false,
  disabled = false,
  dataAction = "promote-comment-to-channel",
  openDataAction = "open-promoted-page-comment",
  onPromote,
  onOpenPromoted,
  className = COMMENT_PILL_BUTTON_CLASS,
  usePlusIcon = false,
}: {
  readonly promoted?: boolean;
  readonly busy?: boolean;
  readonly disabled?: boolean;
  readonly dataAction?: string;
  readonly openDataAction?: string;
  readonly onPromote: () => void;
  readonly onOpenPromoted?: () => void;
  readonly className?: string;
  readonly usePlusIcon?: boolean;
}) {
  const zh = useReaderLocale() === "zh";
  if (promoted && onOpenPromoted) {
    return (
      <button
        type="button"
        data-action={openDataAction}
        onClick={onOpenPromoted}
        className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-1.5 py-0.5 font-medium text-primary transition-colors hover:bg-primary/15"
      >
        <ArrowUpRight className="size-3" aria-hidden="true" />
        <span>{zh ? "查看拆出的频道" : "Open channel"}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      data-action={dataAction}
      disabled={busy || disabled}
      onClick={onPromote}
      title={zh ? "拆出为独立频道继续讨论（保留原出处链接）" : "Turn into a standalone channel to continue discussing (keeps source link)"}
      aria-label={zh ? "拆出独立频道" : "Turn into channel"}
      className={className}
    >
      {busy
        ? <Loader2 aria-hidden="true" className="size-3 animate-spin" />
        : usePlusIcon
          ? <MessageSquarePlus aria-hidden="true" className="size-3" />
          : <ArrowUpRight aria-hidden="true" className="size-3" />}
      <span>{busy ? (zh ? "拆出中…" : "Creating…") : (zh ? "拆出频道" : "Turn into channel")}</span>
    </button>
  );
}
