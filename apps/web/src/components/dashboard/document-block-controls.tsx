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
import { ArrowDown, Check, FileText, Hash, ImagePlus, Loader2, Lock, PanelRightClose, PanelRightOpen, Target, Users } from "lucide-react";
import { DocumentDetailsDrawerFrame } from "@/components/document/document-details-drawer";
import { DocumentHeaderFrame, DocumentInlineTitle } from "@/components/document/document-header";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { SearchGlyph } from "@/components/ui/search-glyph";
import { CodexVoiceControl } from "@/components/voice/codex-voice-control";
import { cn } from "@/lib/utils";
import { openBrowserFileInput } from "./composer-attachment-picker";
import { Face } from "./face";
import { DetailBlock } from "./workspace-admin-views";
import { invocationSelectionsEnvelope } from "./composer-invocation-bindings";
import { sentPictures } from "./inline-attachments";
import type { LiveBlockCompletionContext } from "./live-block-editor";
import type { GoalSubcommand, ReplCommandStatement } from "./repl-command-blocks";
import { CHANNEL_HEADER_BAR_CLASS_NAME } from "./row-frames";
import type { ComposerSendSnapshot, TimelineItem } from "./workspace-shell-message-model";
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
  /** Authoritative channel captured when the inline editor opened (immune to mid-unmount channel switches). */
  readonly channelId?: string;
  readonly body: string;
  readonly afterMessageId?: string;
  readonly underMessageId?: string;
  readonly replyTarget?: TimelineItem | null;
  readonly selections?: AgentInvocationSelection[];
  readonly attachments?: readonly ChannelAttachment[];
  /** Explicit false defers automatic Agent launch while a draft is still mid-typing. */
  readonly launch?: boolean;
  /** Caller-allocated client id so single-owner insert suppression tracks the same row through WS/HTTP arrival. */
  readonly clientMessageId?: string;
  /** Suppresses the optimistic `pending` row while the live insert editor stays mounted for in-place promotion. */
  readonly silentPending?: boolean;
}

/** Builds a canonical first-message `ComposerSendSnapshot` for a newly created conversation. */
export async function prepareNewConversationSendSnapshot(input: {
  readonly channelId: string;
  readonly spaceId: string | null | undefined;
  readonly body: string;
  readonly attachments: readonly ChannelAttachment[];
  readonly selections?: readonly AgentInvocationSelection[];
  readonly launch?: boolean;
}): Promise<ComposerSendSnapshot> {
  const attachments = [...input.attachments];
  const normalized = attachments.length > 0 && input.body.includes("](attachment:")
    ? sentPictures(
        { body: input.body, selections: input.selections ? [...input.selections] : [] },
        (ref) => {
          const at = attachments.findIndex((item) => item.id === ref);
          return at < 0 ? undefined : at + 1;
        },
      )
    : { body: input.body, selections: input.selections ? [...input.selections] : [] };
  const invocationSelections = normalized.selections.length && input.spaceId
    ? await invocationSelectionsEnvelope(normalized.body, normalized.selections, input.spaceId)
    : undefined;
  return {
    body: normalized.body,
    rawText: normalized.body,
    channelId: input.channelId,
    attachments,
    ...(invocationSelections ? { invocationSelections } : {}),
    ...(input.launch === false ? { launch: false } : {}),
  };
}

/** Shared header bar for drafting a new Flow inside the unified document surface or companion panel. */
export function DraftChannelHeaderBar({
  mode,
  modeLabel,
  headingLabel,
  customTitle = "",
  draftKey = "draft-new-flow",
  hasDraftText,
  disabled,
  detailsOpen = false,
  spaceId,
  showVoice = false,
  onToggleMode,
  onCustomTitleChange,
  onAttachFiles,
  onToggleDetails,
  onOpenSearch,
}: {
  readonly mode: "open" | "closed";
  readonly modeLabel: string;
  readonly headingLabel: string;
  readonly customTitle?: string;
  readonly draftKey?: string;
  readonly hasDraftText: boolean;
  readonly disabled: boolean;
  readonly detailsOpen?: boolean;
  readonly spaceId?: string | null;
  readonly showVoice?: boolean;
  readonly onToggleMode: () => void;
  readonly onCustomTitleChange?: (nextTitle: string) => void;
  readonly onAttachFiles?: (files: readonly File[]) => void;
  readonly onToggleDetails?: () => void;
  readonly onOpenSearch?: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const effectiveDisplay = customTitle.trim() || headingLabel;
  const effectiveValue = customTitle.trim() || (hasDraftText ? headingLabel : "");
  const isPlaceholderTitle = !customTitle.trim() && !hasDraftText;

  return (
    <DocumentHeaderFrame
      as="div"
      className={CHANNEL_HEADER_BAR_CLASS_NAME}
      style={{ alignItems: "flex-start", height: "auto", minHeight: 0 }}
      actionsClassName="app-channel-header-actions"
      left={
        <div className="min-w-0 flex-1">
          <DocumentInlineTitle
            resetKey={draftKey}
            value={effectiveValue}
            displayValue={effectiveDisplay}
            canRename={Boolean(onCustomTitleChange) && !disabled}
            onRename={(nextName) => onCustomTitleChange?.(nextName)}
            inputAriaLabel="Flow title"
            saveLabel="Save flow title"
            renameTitle="Name this flow"
            renameAriaLabel="Name this flow"
            titleTestId="draft-flow-title"
            formClassName="flex max-w-full items-center gap-1"
            inputClassName="h-8 min-w-0 max-w-full flex-1 rounded border border-border bg-background px-2 text-[18px] font-black leading-none outline-none focus:border-primary"
            saveButtonClassName="flex size-8 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
            groupClassName="group flex max-w-full items-center gap-1 text-[18px] font-black leading-none md:text-[18px]"
            titleClassName={cn("truncate", isPlaceholderTitle && "text-muted-foreground/75")}
            titleEditableClassName="cursor-text rounded-sm px-0.5 hover:bg-muted/60"
            renameButtonClassName="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-100 hover:bg-muted hover:text-foreground focus-visible:opacity-100 disabled:pointer-events-none disabled:opacity-50 md:opacity-0 md:group-hover:opacity-100"
            renameIconClassName="size-4"
            editingLeading={
              mode === "closed"
                ? <Lock className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                : <Hash className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            }
            leading={
              <button
                type="button"
                title={modeLabel}
                aria-label={modeLabel}
                disabled={disabled}
                onMouseDown={(event) => event.preventDefault()}
                onClick={onToggleMode}
                className="-ml-1 flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
              >
                {mode === "closed" ? <Lock className="size-5" aria-hidden="true" /> : <Hash className="size-5" aria-hidden="true" />}
              </button>
            }
          />
        </div>
      }
      actions={
        <>
          {onAttachFiles && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                data-testid="draft-channel-file-input"
                onChange={(event) => {
                  const picked = event.currentTarget.files ? Array.from(event.currentTarget.files) : [];
                  event.currentTarget.value = "";
                  if (picked.length > 0) onAttachFiles(picked);
                }}
              />
              <button
                type="button"
                title="Attach photo, video, or file"
                aria-label="Attach photo or video"
                data-testid="draft-channel-attach"
                disabled={disabled}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => openBrowserFileInput(fileInputRef.current)}
                className="hidden size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50 md:flex"
              >
                <ImagePlus className="size-4" aria-hidden="true" />
              </button>
            </>
          )}
          {showVoice && spaceId && <CodexVoiceControl spaceId={spaceId} />}
          {onToggleDetails && (
            <button
              type="button"
              title="Flow details"
              aria-label="Channel details"
              aria-expanded={detailsOpen}
              onMouseDown={(event) => event.preventDefault()}
              onClick={onToggleDetails}
              className={cn(
                "relative hidden size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground xl:flex",
                detailsOpen && "text-foreground",
              )}
            >
              {detailsOpen
                ? <PanelRightClose className="size-4" aria-hidden="true" />
                : <PanelRightOpen className="size-4" aria-hidden="true" />}
            </button>
          )}
          {onOpenSearch && (
            <button
              type="button"
              title="Search (⌘F / Ctrl+F)"
              aria-label="Search"
              onMouseDown={(event) => event.preventDefault()}
              onClick={onOpenSearch}
              data-search-anchor=""
              className="app-channel-search hidden size-8 shrink-0 items-center justify-center rounded border-0 bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground md:flex"
            >
              <SearchGlyph className="size-4" />
            </button>
          )}
        </>
      }
    />
  );
}

/**
 * Calm docked right-hand details rail for a new Flow draft so `xl+` viewports
 * never shift horizontally when pause auto-commit promotes the draft into a persisted Flow.
 */
export function DraftFlowDetailsDrawer({
  mode,
  author,
}: {
  readonly mode: "open" | "closed";
  readonly author: { readonly id: string; readonly name: string } | null;
}) {
  return (
    <DocumentDetailsDrawerFrame
      ariaLabel="New flow details"
      overlayTitle="New flow"
      testId="draft-flow-details"
    >
      <div className="app-material-scroll-viewport min-h-0 flex-1 overflow-y-auto">
        <div className="app-material-scroll-content min-h-full space-y-4 p-4">
          <DetailBlock
            title="Summary"
            icon={<FileText className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />}
          >
            <div className="space-y-1.5 text-[13px] leading-[1.65] text-muted-foreground">
              <p>
                {mode === "closed"
                  ? "Private flow · only people you add can see it."
                  : "Open flow · everyone in the Space can see it."}
              </p>
              <p>Durable decisions automatically crystallize into Memory.</p>
            </div>
          </DetailBlock>
          {author && (
            <DetailBlock
              title="Collaborators"
              icon={<Users className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />}
            >
              <div className="flex items-center gap-2 py-0.5 text-[12px]">
                <Face
                  of={{ kind: "user", id: author.id, name: author.name }}
                  size="xs"
                  status="online"
                  className="shrink-0"
                />
                <span className="truncate font-semibold text-foreground">{author.name}</span>
                <span className="text-muted-foreground">You</span>
              </div>
            </DetailBlock>
          )}
        </div>
      </div>
    </DocumentDetailsDrawerFrame>
  );
}

/** Resolves a bound block's TimelineItem (or synthesizes a minimal handle before the WS echo arrives). */
export function resolveBoundTimelineItem(
  timeline: readonly TimelineItem[],
  blockId: string,
  channelId: string | undefined,
  currentUserIdentityId: string,
): TimelineItem {
  const existing = timeline.find((item) => item.messageId === blockId);
  if (existing) return existing;
  const userId = currentUserIdentityId.startsWith("user:") ? currentUserIdentityId.slice(5) : currentUserIdentityId;
  return {
    id: blockId,
    messageId: blockId,
    ...(channelId ? { channelId } : {}),
    author: "",
    body: "",
    sentAt: new Date().toISOString(),
    face: { kind: "user", id: userId, name: "" },
    own: true,
    senderKind: "user",
    senderId: currentUserIdentityId,
  };
}

/** Projects `LiveBlockCommitMeta` into `onEdit` options for an in-place bound block editor. */
export function buildBoundEditOptions(meta: {
  readonly notifyAgents: boolean;
  readonly baseBody?: string;
  readonly diffPreviousBody?: string;
  readonly attachments?: readonly ChannelAttachment[];
  readonly selections?: AgentInvocationSelection[];
  readonly recoveryOpIds?: readonly string[];
}) {
  return {
    notifyAgents: meta.notifyAgents,
    ...(meta.baseBody !== undefined ? { baseBody: meta.baseBody } : {}),
    ...(meta.diffPreviousBody !== undefined ? { diffPreviousBody: meta.diffPreviousBody } : {}),
    ...(meta.attachments?.length ? { attachments: meta.attachments } : {}),
    ...(meta.selections?.length ? { selections: meta.selections } : {}),
    ...(meta.recoveryOpIds?.length ? { recoveryOpIds: meta.recoveryOpIds } : {}),
  };
}

/** Builds an `InlineBlockCommitInput` from a `LiveBlockEditor` commit callback and placement context. */
export function buildInlineBlockCommitInput(
  body: string,
  meta: Pick<InlineBlockCommitInput, "selections" | "attachments" | "launch">,
  extra?: Omit<InlineBlockCommitInput, "body" | "selections" | "attachments" | "launch">,
): InlineBlockCommitInput {
  return {
    body,
    selections: meta.selections,
    attachments: meta.attachments,
    ...(meta.launch === false ? { launch: false } : {}),
    ...extra,
  };
}

export type DocumentComposeActionsContextValue = Readonly<{
  commitInlineBlock?: (input: InlineBlockCommitInput) => Promise<string | null | void>;
  uploadInlineImage?: (file: File, options?: DocumentAttachmentUploadOptions) => Promise<ChannelAttachment | null>;
}>;

export type DocumentComposeContextValue = Readonly<{
  completion?: LiveBlockCompletionContext;
  commitInlineBlock?: (input: InlineBlockCommitInput) => Promise<string | null | void>;
  uploadInlineImage?: (file: File, options?: DocumentAttachmentUploadOptions) => Promise<ChannelAttachment | null>;
  mentionCandidates?: readonly InlineMentionCandidate[];
}>;

export const DocumentComposeActionsContext = createContext<DocumentComposeActionsContextValue | null>(null);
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
 * True when the tail live-insert editor currently owns the conversation's
 * leading block (no visible renderable row precedes the suppressed tail block).
 * Keeping the tail draft host parked above `<Virtuoso>` while true preserves
 * document order (e.g. first message `m1` above `xmatrix-summon:m1` and early
 * Agent replies) and avoids DOM reparenting or focus/IME interruption when
 * auto-summon fires while the user is still typing.
 */
export function isLeadingSuppressedTailBlock(input: {
  readonly timeline: readonly Pick<TimelineItem, "id" | "messageId" | "recalledAt">[];
  readonly suppressedTailIds?: ReadonlySet<string>;
  readonly inlineSuppressedIds?: ReadonlySet<string>;
  readonly continuedTurnFailures?: ReadonlySet<string>;
  readonly hostedCommentMessageIds?: ReadonlySet<string>;
}): boolean {
  const {
    timeline,
    suppressedTailIds,
    inlineSuppressedIds,
    continuedTurnFailures,
    hostedCommentMessageIds,
  } = input;
  if (!suppressedTailIds || suppressedTailIds.size === 0) return false;
  for (const item of timeline) {
    if (
      item.recalledAt
      || continuedTurnFailures?.has(item.id)
      || (item.messageId && hostedCommentMessageIds?.has(item.messageId))
    ) {
      continue;
    }
    if (isTimelineItemSuppressedByLiveInsert(item, suppressedTailIds)) {
      return true;
    }
    if (isTimelineItemSuppressedByLiveInsert(item, inlineSuppressedIds)) {
      continue;
    }
    return false;
  }
  return false;
}

/**
 * Single-owner live-insert commit coordinator backed by Z3-proved `liveInsertCommitStart`.
 * Guarantees explicit commits dismiss synchronously BEFORE `await` while seamless
 * promotions suppress the matching timeline row until atomic handoff / cancel / error.
 */
export function useLiveInsertCommitOwner(resetKey: string | undefined) {
  const [suppressedIds, setSuppressedIds] = useState<ReadonlySet<string>>(() => new Set());
  const activeClientIdRef = useRef<string | null>(null);
  const activeBoundBlockIdRef = useRef<string | null>(null);

  const add = useCallback((id: string) => {
    setSuppressedIds((current) => {
      if (current.has(id)) return current;
      const next = new Set(current);
      next.add(id);
      return next;
    });
  }, []);

  const bindBlock = useCallback((blockId: string) => {
    if (!blockId) return;
    activeBoundBlockIdRef.current = blockId;
    add(blockId);
  }, [add]);

  const release = useCallback((targetId?: string | null) => {
    const toRemove = new Set<string>();
    if (targetId) toRemove.add(targetId);
    if (targetId === undefined || targetId === activeBoundBlockIdRef.current || targetId === activeClientIdRef.current) {
      if (activeClientIdRef.current) {
        toRemove.add(activeClientIdRef.current);
        activeClientIdRef.current = null;
      }
      if (activeBoundBlockIdRef.current) {
        toRemove.add(activeBoundBlockIdRef.current);
        activeBoundBlockIdRef.current = null;
      }
    }
    if (toRemove.size === 0) return;
    setSuppressedIds((current) => {
      let changed = false;
      for (const id of toRemove) {
        if (current.has(id)) {
          changed = true;
          break;
        }
      }
      if (!changed) return current;
      const next = new Set(current);
      for (const id of toRemove) next.delete(id);
      return next;
    });
  }, []);

  useEffect(() => {
    activeClientIdRef.current = null;
    activeBoundBlockIdRef.current = null;
    setSuppressedIds((current) => (current.size > 0 ? new Set() : current));
  }, [resetKey]);

  const runCommit = useCallback(async <Receipt,>(
    seamlessBind: boolean,
    dismissEditorNow: () => void,
    send: (options: { clientMessageId?: string; silentPending: boolean }) => Promise<Receipt | null | void>,
    retryOpeningSend = false,
  ): Promise<Receipt | null> => {
    const openingClientId = retryOpeningSend ? activeClientIdRef.current : null;
    const plan = liveInsertCommitStart(seamlessBind || openingClientId !== null);
    let clientMessageId: string | undefined;
    if (plan.dismissEditorNow) {
      dismissEditorNow();
    } else if (plan.suppressTimelineRow) {
      clientMessageId = openingClientId ?? allocateLiveInsertClientId();
      activeClientIdRef.current = clientMessageId;
      add(clientMessageId);
    }
    try {
      const committedId = (await send({
        ...(clientMessageId ? { clientMessageId } : {}),
        silentPending: plan.silentPending,
      })) ?? null;
      if (!committedId && clientMessageId && !retryOpeningSend) release(clientMessageId);
      return committedId;
    } catch (error) {
      if (clientMessageId && !retryOpeningSend) release(clientMessageId);
      throw error;
    }
  }, [add, release]);

  return { suppressedIds, bindBlock, release, runCommit };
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
      title="回到文末继续输入"
      onClick={onClick}
      style={{ borderRadius: 9999 }}
      className="pointer-events-auto inline-flex h-7 items-center gap-1 px-2.5 text-xs font-medium text-foreground/85 transition-colors hover:text-foreground animate-in fade-in-0 slide-in-from-bottom-1 duration-150 motion-reduce:animate-none"
    >
      <ArrowDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
      <span>Jump to end</span>
    </PaperPopover>
  );
});
