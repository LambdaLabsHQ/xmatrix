"use client";

import { createContext, memo, useContext, useState, type ReactNode } from "react";
import type {
  AgentInvocationQueryPage,
  ChannelAttachment,
  FaceOf,
  SerializedAgentInvocationRejection,
  SerializedAgentLaunch,
} from "@xmatrix/protocol";
import { ArrowDown, Check, ChevronRight, CornerDownRight, Loader2, Target, X } from "lucide-react";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { cn } from "@/lib/utils";
import type { GoalSubcommand, ReplCommandStatement } from "./repl-command-blocks";
import type { TimelineItem } from "./workspace-shell-message-model";

export type DocumentInlinePlacement = "under" | "after";

export type DocumentInlineComposerOptions = {
  draftIdentity?: string;
  replyTarget?: TimelineItem | null;
  afterMessageId?: string;
  underMessageId?: string;
  initialText?: string;
  placeholder?: string;
  onClose?: () => void;
};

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
  readonly attachments?: readonly ChannelAttachment[];
}

export type DocumentComposeContextValue = Readonly<{
  renderInlineComposer: (options: DocumentInlineComposerOptions) => ReactNode;
  commitInlineBlock?: (input: InlineBlockCommitInput) => Promise<void>;
  uploadInlineImage?: (file: File) => Promise<ChannelAttachment | null>;
  mentionCandidates?: readonly InlineMentionCandidate[];
}>;

export const DocumentComposeContext = createContext<DocumentComposeContextValue | null>(null);

function singleLineSummary(text: string): string {
  const firstNonEmpty = text
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .find(Boolean) ?? "";
  return firstNonEmpty.length > 96 ? `${firstNonEmpty.slice(0, 95)}…` : firstNonEmpty;
}

/**
 * Single-line expandable provenance bar (`↳ prompt`) retired directly above an
 * Agent block when a concise human prompt sits immediately above its `under:`
 * result. Shows zero chat-style author prefix in the main reading flow.
 */
export const DocumentProvenanceBar = memo(function DocumentProvenanceBar({
  provenance,
  onJump,
}: {
  provenance: TimelineItem;
  onJump?: (messageId: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const summary = singleLineSummary(provenance.body);
  const sourceMessageId = provenance.messageId || provenance.id;

  return (
    <div
      className="mb-1.5"
      data-testid="document-provenance-bar"
      data-source-message-id={sourceMessageId}
    >
      <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
        <button
          type="button"
          aria-expanded={expanded}
          title={provenance.author ? `From ${provenance.author}` : undefined}
          onClick={(event) => {
            event.stopPropagation();
            setExpanded((current) => !current);
          }}
          className="inline-flex min-w-0 max-w-full items-center gap-1 rounded px-1 py-0.5 text-left transition-colors hover:bg-muted/60 hover:text-foreground"
        >
          <CornerDownRight className="size-3 shrink-0 opacity-70" aria-hidden="true" />
          <span className="truncate">{summary}</span>
          <ChevronRight
            className={cn(
              "size-3 shrink-0 opacity-60 transition-transform duration-150",
              expanded && "rotate-90",
            )}
            aria-hidden="true"
          />
        </button>
      </div>
      {expanded && (
        <div
          data-testid="document-provenance-expanded"
          className="mt-1 border-l-2 border-foreground/15 pl-2.5 text-xs whitespace-pre-wrap break-words text-muted-foreground"
        >
          <div>{provenance.body}</div>
          {onJump && sourceMessageId && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onJump(sourceMessageId);
              }}
              className="mt-1 inline-flex items-center text-[11px] font-medium text-foreground/70 hover:text-foreground hover:underline"
            >
              Locate source
            </button>
          )}
        </div>
      )}
    </div>
  );
});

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
 * Pure-paper REPL staging block opened directly at a specific document block:
 * zero nested rounded/glass box ("框套框"), explicit `Under block` (`under:`) /
 * `After block` (`after:`) placement, and `Edit ≠ Eval` on multi-line, code, and
 * command statements.
 */
export const DocumentInlineComposerSlot = memo(function DocumentInlineComposerSlot({
  message,
  channelId,
  initialPlacement = "under",
  initialText,
  seed = 0,
  onClose,
}: {
  message: TimelineItem;
  channelId: string;
  initialPlacement?: DocumentInlinePlacement;
  initialText?: string;
  seed?: number;
  onClose: () => void;
}) {
  const compose = useContext(DocumentComposeContext);
  const [placement, setPlacement] = useState<DocumentInlinePlacement>(initialPlacement);
  if (!compose || !message.messageId) return null;

  const draftIdentity = initialText
    ? `doc-inline:${channelId}:${message.messageId}:seed-${seed}`
    : `doc-inline:${channelId}:${message.messageId}`;

  return (
    <div
      className="relative z-10 mt-2 pt-1"
      data-document-inline-composer={message.messageId}
      data-document-placement={placement}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-1" role="group" aria-label="Block placement">
          <button
            type="button"
            data-placement="under"
            aria-pressed={placement === "under"}
            onClick={() => setPlacement("under")}
            className={cn(
              "rounded px-1.5 py-0.5 font-medium transition-colors",
              placement === "under"
                ? "bg-foreground/10 text-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            Under block
          </button>
          <button
            type="button"
            data-placement="after"
            aria-pressed={placement === "after"}
            onClick={() => setPlacement("after")}
            className={cn(
              "rounded px-1.5 py-0.5 font-medium transition-colors",
              placement === "after"
                ? "bg-foreground/10 text-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            After block
          </button>
          <span className="ml-1 hidden sm:inline">
            · Multi-line / command: Enter newline, ⌘↵ or Eval to run
          </span>
        </div>
        <button
          type="button"
          aria-label="Close inline editor"
          onClick={onClose}
          className="inline-flex size-5 items-center justify-center rounded hover:bg-muted hover:text-foreground"
        >
          <X className="size-3" aria-hidden="true" />
        </button>
      </div>
      {compose.renderInlineComposer({
        draftIdentity,
        replyTarget: null,
        underMessageId: placement === "under" ? message.messageId : undefined,
        afterMessageId: placement === "after" ? message.messageId : undefined,
        initialText,
        placeholder:
          placement === "under"
            ? "Write under this block, or @agent /command…"
            : "Write after this block, or @agent /command…",
        onClose,
      })}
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
