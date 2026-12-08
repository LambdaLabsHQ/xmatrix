"use client";

import { useState } from "react";
import { ArrowUpRight, Check, Loader2, MessageSquarePlus } from "lucide-react";
import type { FaceOf } from "@xmatrix/protocol";
import { Face } from "@/components/dashboard/face";
import { formatRelativeAge } from "@/components/dashboard/time-display";
import { useAuth } from "@/lib/auth-context";

export const COMMENT_PILL_BUTTON_CLASS =
  "inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-full px-2 text-[11.5px] font-medium text-muted-foreground transition hover:bg-foreground/8 hover:text-foreground disabled:opacity-45";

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
    <div className="flex items-center gap-1.5">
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

/** Shared Resolve / Resolving ("AI 结晶中…") / Direct Dismiss controls for Channel & Page comments. */
export function CommentResolveControls({
  status,
  busy,
  onInitiateResolve,
  onDismiss,
  resolveTitle = "发起解决：让 AI 总结并结晶到页面",
  dismissTitle = "不等待 AI，直接标记为已解决并收起",
  resolvingLabel = "AI 结晶中…",
  dismissLabel = "直接收起",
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
  if (status === "resolving") {
    return (
      <div className="flex shrink-0 items-center gap-1" data-comment-resolve-state="resolving">
        <span className="inline-flex h-6 items-center gap-1 rounded-full bg-foreground/6 px-2 text-[11.5px] font-medium text-muted-foreground">
          <Loader2 aria-hidden="true" className="size-3 animate-spin" />
          <span>{resolvingLabel}</span>
        </span>
        {onDismiss && (
          <button
            type="button"
            data-action="mark-reduction-resolved"
            disabled={busy}
            onClick={onDismiss}
            title={dismissTitle}
            aria-label={dismissTitle}
            className={COMMENT_PILL_BUTTON_CLASS}
          >
            <span>{dismissLabel}</span>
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
      title={resolveTitle}
      aria-label={resolveTitle}
      className={COMMENT_PILL_BUTTON_CLASS}
    >
      {busy ? <Loader2 aria-hidden="true" className="size-3 animate-spin" /> : <Check aria-hidden="true" className="size-3" />}
      <span>{busy ? "发起中…" : "解决"}</span>
    </button>
  );
}

/** Shared explicit "拆出频道" ("Turn into Channel") action across Channel and Page comments. */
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
  if (promoted && onOpenPromoted) {
    return (
      <button
        type="button"
        data-action={openDataAction}
        onClick={onOpenPromoted}
        className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-1.5 py-0.5 font-medium text-primary transition-colors hover:bg-primary/15"
      >
        <ArrowUpRight className="size-3" aria-hidden="true" />
        <span>查看拆出的频道</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      data-action={dataAction}
      disabled={busy || disabled}
      onClick={onPromote}
      title="拆出为独立频道继续讨论（保留原出处链接）"
      aria-label="拆出独立频道"
      className={className}
    >
      {busy
        ? <Loader2 aria-hidden="true" className="size-3 animate-spin" />
        : usePlusIcon
          ? <MessageSquarePlus aria-hidden="true" className="size-3" />
          : <ArrowUpRight aria-hidden="true" className="size-3" />}
      <span>{busy ? "拆出中…" : "拆出频道"}</span>
    </button>
  );
}
