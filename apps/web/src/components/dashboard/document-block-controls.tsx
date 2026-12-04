"use client";

import { createContext, memo, useCallback, useEffect, useRef, useState } from "react";
import { liveInsertCommitStart } from "@xmatrix/core-mbt";
import type {
  AgentInvocationQueryPage,
  AgentInvocationSelection,
  ChannelAttachment,
  FaceOf,
  SerializedAgentInvocationRejection,
  SerializedAgentLaunch,
} from "@xmatrix/protocol";
import { ArrowDown, Check, Loader2, Target } from "lucide-react";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { cn } from "@/lib/utils";
import type { LiveBlockCompletionContext } from "./live-block-editor";
import type { GoalSubcommand, ReplCommandStatement } from "./repl-command-blocks";
import type { SentLaunchDecision } from "./sent-launch-decision";
import type { TimelineItem } from "./workspace-shell-message-model";
import type { DocumentAttachmentUploadOptions } from "./workspace-shell-recovered";

export type DocumentInlinePlacement = "under" | "after";

export interface InlineMentionCandidate {
  readonly kind: "agent" | "user";
  readonly id: string;
  readonly token: string;
  readonly label: string;
  readonly detail?: string;
  readonly face: FaceOf;
}

export interface InlineBlockCommitInput {
  readonly body: string;
  readonly afterMessageId?: string;
  readonly underMessageId?: string;
  readonly replyTarget?: TimelineItem | null;
  readonly selections?: AgentInvocationSelection[];
  readonly attachments?: readonly ChannelAttachment[];
  /** Explicit false declines automatic first-message Agent launch. */
  readonly launch?: boolean;
  /** Handed-over in-flight Jev decision from `LiveBlockEditor` when committed before preview settled. */
  readonly pendingLaunch?: SentLaunchDecision;
  /** Caller-allocated client id so single-owner insert suppression tracks the same row through WS/HTTP arrival. */
  readonly clientMessageId?: string;
  /** Suppresses the optimistic `pending` row while the live insert editor stays mounted for in-place promotion. */
  readonly silentPending?: boolean;
}

/** Builds an `InlineBlockCommitInput` from a `LiveBlockEditor` commit callback and placement context. */
export function buildInlineBlockCommitInput(
  body: string,
  meta: Pick<InlineBlockCommitInput, "selections" | "attachments" | "launch" | "pendingLaunch">,
  extra?: Omit<InlineBlockCommitInput, "body" | "selections" | "attachments" | "launch" | "pendingLaunch">,
): InlineBlockCommitInput {
  return {
    body,
    selections: meta.selections,
    attachments: meta.attachments,
    ...(meta.launch === false ? { launch: false } : {}),
    ...(meta.pendingLaunch ? { pendingLaunch: meta.pendingLaunch } : {}),
    ...extra,
  };
}

export type DocumentComposeContextValue = Readonly<{
  completion?: LiveBlockCompletionContext;
  commitInlineBlock?: (input: InlineBlockCommitInput) => Promise<string | null | void>;
  uploadInlineImage?: (file: File, options?: DocumentAttachmentUploadOptions) => Promise<ChannelAttachment | null>;
  mentionCandidates?: readonly InlineMentionCandidate[];
}>;

export const DocumentComposeContext = createContext<DocumentComposeContextValue | null>(null);

/** Allocates a caller-known `clientMessageId` so live-insert suppression tracks the same row across WS/HTTP arrival. */
function allocateLiveInsertClientId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `live-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** True when a timeline row belongs to a live insert editor that still owns the visual copy. */
export function isTimelineItemSuppressedByLiveInsert(
  item: Pick<TimelineItem, "id" | "messageId">,
  suppressedA?: ReadonlySet<string>,
  suppressedB?: ReadonlySet<string>,
): boolean {
  if ((!suppressedA || suppressedA.size === 0) && (!suppressedB || suppressedB.size === 0)) {
    return false;
  }
  const clientId = item.id.startsWith("client:") ? item.id.slice(7) : undefined;
  return Boolean(
    (clientId && (suppressedA?.has(clientId) || suppressedB?.has(clientId)))
    || (item.messageId && (suppressedA?.has(item.messageId) || suppressedB?.has(item.messageId))),
  );
}

/**
 * Single-owner live-insert commit coordinator backed by Z3-proved `liveInsertCommitStart`.
 * Guarantees explicit commits dismiss synchronously BEFORE `await` while seamless
 * promotions suppress the matching timeline row until atomic handoff / cancel / error.
 */
export function useLiveInsertCommitOwner(resetKey: string | undefined) {
  const [suppressedIds, setSuppressedIds] = useState<ReadonlySet<string>>(() => new Set());
  const activeClientIdRef = useRef<string | null>(null);

  const add = useCallback((clientId: string) => {
    setSuppressedIds((current) => {
      if (current.has(clientId)) return current;
      const next = new Set(current);
      next.add(clientId);
      return next;
    });
  }, []);

  const release = useCallback((clientId?: string | null) => {
    const target = clientId === undefined ? activeClientIdRef.current : clientId;
    if (!target) return;
    if (activeClientIdRef.current === target) activeClientIdRef.current = null;
    setSuppressedIds((current) => {
      if (!current.has(target)) return current;
      const next = new Set(current);
      next.delete(target);
      return next;
    });
  }, []);

  useEffect(() => {
    activeClientIdRef.current = null;
    setSuppressedIds((current) => (current.size > 0 ? new Set() : current));
  }, [resetKey]);

  const runCommit = useCallback(async (
    seamlessPromote: boolean,
    dismissEditorNow: () => void,
    send: (options: { clientMessageId?: string; silentPending: boolean }) => Promise<string | null | void>,
  ): Promise<string | null> => {
    const plan = liveInsertCommitStart(seamlessPromote);
    let clientMessageId: string | undefined;
    if (plan.dismissEditorNow) {
      dismissEditorNow();
    } else if (plan.suppressTimelineRow) {
      clientMessageId = allocateLiveInsertClientId();
      activeClientIdRef.current = clientMessageId;
      add(clientMessageId);
    }
    try {
      const committedId = (await send({
        ...(clientMessageId ? { clientMessageId } : {}),
        silentPending: plan.silentPending,
      })) ?? null;
      if (!committedId && clientMessageId) release(clientMessageId);
      return committedId;
    } catch (error) {
      if (clientMessageId) release(clientMessageId);
      throw error;
    }
  }, [add, release]);

  return { suppressedIds, release, runCommit };
}

const GOAL_ACTION_LABEL: Record<GoalSubcommand, string> = {
  set: "Goal set",
  replace: "Goal replaced",
  clear: "Goal cleared",
  pause: "Goal paused",
  resume: "Goal resumed",
  status: "Goal status",
};

/**
 * Visible flat-paper execution receipt for `/goal` command blocks so goals read
 * as auditable text-as-code statements alongside `/model`, `/effort`, `handoff`,
 * `reborn`, and `stop`.
 */
export const GoalCommandReceiptBar = memo(function GoalCommandReceiptBar({
  statement,
  launches = [],
  rejections = [],
  executions = [],
}: {
  statement: ReplCommandStatement;
  launches?: readonly SerializedAgentLaunch[];
  rejections?: readonly SerializedAgentInvocationRejection[];
  executions?: NonNullable<AgentInvocationQueryPage["executions"]>;
}) {
  const goalAction: GoalSubcommand = statement.goalAction ?? "status";
  const hasFailure =
    rejections.length > 0 ||
    launches.some((item) => item.state === "failed" || Boolean(item.errorCode)) ||
    executions.some((item) => item.state === "failed");
  const isRunning =
    launches.some((item) => item.state === "spawned") ||
    executions.some((item) => item.state === "running");
  const isQueued =
    launches.some((item) => item.state === "queued" || item.state === "prepared" || item.state === "admitted") ||
    executions.some((item) => item.state === "accepted");
  const isApplied =
    executions.some((item) => item.state === "completed") ||
    launches.some((item) => Boolean(item.firstReplyAt || item.connectedAt)) ||
    (!hasFailure && !isRunning && !isQueued);

  const statusLabel = hasFailure
    ? "Failed"
    : isRunning
      ? "Working"
      : isQueued
        ? "Queued"
        : isApplied
          ? "Applied"
          : "Sent";

  return (
    <div
      data-testid="goal-command-receipt"
      data-command-action={goalAction}
      data-receipt-status={statusLabel.toLowerCase()}
      className="mt-1.5 flex flex-wrap items-center gap-1.5 border-l-2 border-foreground/15 pl-2.5 text-xs text-muted-foreground"
    >
      <Target className="size-3.5 shrink-0 text-primary/80" aria-hidden="true" />
      <span className="font-semibold text-foreground/85">
        {GOAL_ACTION_LABEL[goalAction]}
      </span>
      {statement.target && (
        <span className="font-mono text-[11px] text-foreground/75">@{statement.target}</span>
      )}
      {statement.value && (
        <span className="max-w-md truncate text-muted-foreground">· {statement.value}</span>
      )}
      <span
        className={cn(
          "ml-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold",
          hasFailure
            ? "bg-destructive/10 text-destructive"
            : isRunning
              ? "bg-primary/10 text-primary"
              : "bg-muted text-foreground/80",
        )}
      >
        {isRunning ? (
          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
        ) : !hasFailure ? (
          <Check className="size-3" aria-hidden="true" />
        ) : null}
        <span>{statusLabel}</span>
      </span>
    </div>
  );
});

/**
 * Margin pill shown when the reader has scrolled up away from the document's
 * tail draft block; clicking returns to the tail draft and focuses it.
 */
export const DocumentJumpToTail = memo(function DocumentJumpToTail({
  onClick,
}: {
  onClick: () => void;
}) {
  return (
    <PaperPopover
      as="button"
      type="button"
      data-testid="timeline-jump-to-tail"
      aria-label="Jump to end"
      onClick={onClick}
      style={{ borderRadius: 9999 }}
      className="pointer-events-auto inline-flex h-7 items-center gap-1 px-2.5 text-xs font-medium text-foreground/85 transition-colors hover:text-foreground animate-in fade-in-0 slide-in-from-bottom-1 duration-150 motion-reduce:animate-none"
    >
      <ArrowDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
      <span>Jump to end</span>
    </PaperPopover>
  );
});
