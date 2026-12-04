"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { Hash, Lock, LockOpen } from "lucide-react";
import { liveInsertCommitStart, liveInsertNewConversationCancelAction } from "@xmatrix/core-mbt";
import {
  automaticConversationName,
  spaceVisibilityScope,
  type ChannelAttachment,
  type ChannelSnapshot,
  type SerializedSpace,
  type SerializedWorkspace,
} from "@xmatrix/protocol";
import { cn } from "@/lib/utils";
import { extractTransferFiles } from "./composer-attachment-drop";
import { useAttachmentDropSink } from "./composer-attachment-drop-zone";
import type { ComposerField } from "./composer-editor";
import { DraftChannelHeaderBar, prepareNewConversationSendSnapshot } from "./document-block-controls";
import {
  LazyLiveBlockEditor as LiveBlockEditor,
  type LiveBlockCommitMeta,
  type LiveBlockCompletionContext,
} from "./lazy-live-block-editor";
import type { MentionLocalContext } from "./mention-complete";
import {
  DOCUMENT_COLUMN_CLASS_NAME,
  MESSAGE_COLUMN_CLASS_NAME,
  MESSAGE_ROW_CLASS_NAME,
  MESSAGE_ROW_HEADED_CLASS_NAME,
  TIMELINE_TOP_PADDING_CLASS_NAME,
} from "./row-frames";
import { SpaceAllowanceNotice } from "./space-allowance-notice";
import { useSystemBackDismiss } from "./use-system-back";
import type { ComposerSendSnapshot } from "./workspace-shell-message-model";
import { uploadDocumentAttachment, type DocumentAttachmentUploadOptions } from "./workspace-shell-recovered";

/**
 * A new conversation opens as the exact same borderless WYSIWYG document page
 * it becomes once written: no starter pills, no desktop media bar, and no
 * layout jump on first commit. Pause auto-commit creates the channel in place
 * while keeping focus unbroken, then promotes directly into live block edit mode.
 */
export function NewConversation({
  space, token, workspaces, localContext, autoFocus, onCreate, onSend, onEditBoundBlock, onActivateCreatedChannel, onCancel, onOpenAppsForSpace,
  onEditHarnessProfile, onToggleDetails, onOpenSearch, detailsOpen = false, presenceLabel, initialDraft = "",
  error = null, allowance, companion = false,
}: {
  /** What the blank paper opens holding, for the person to continue or commit. */
  initialDraft?: string;
  /** Why the last conversation started here could not be made. */
  error?: string | null;
  space: SerializedSpace | null;
  token: string | null;
  workspaces: SerializedWorkspace[];
  localContext: MentionLocalContext | null;
  /** False on a phone: prevent auto-popping the soft keyboard on navigation. */
  autoFocus: boolean;
  onCreate: (body: string, mode: "open" | "closed") => Promise<ChannelSnapshot>;
  onSend: (
    channel: ChannelSnapshot,
    snapshot: ComposerSendSnapshot,
    options?: { clientMessageId?: string; deferChannelSwitch?: boolean; silentPending?: boolean },
  ) => Promise<string | null | void>;
  onEditBoundBlock?: (channel: ChannelSnapshot, blockId: string, body: string, meta: LiveBlockCommitMeta) => void | Promise<void>;
  onActivateCreatedChannel?: (channel: ChannelSnapshot) => void;
  onCancel: () => void;
  onOpenAppsForSpace: (spaceId: string) => void;
  onEditHarnessProfile?: (harness: string) => void;
  onToggleDetails?: () => void;
  onOpenSearch?: () => void;
  detailsOpen?: boolean;
  presenceLabel?: string;
  /** Says, under the conversation, how close this Space is to having its writes refused. */
  allowance?: { userId: string; onOpenBilling?: () => void };
  /** Rendered inside the Chrome extension side panel, which provides its own bar above this surface. */
  companion?: boolean;
}) {
  const [mode, setMode] = useState<"open" | "closed">("open");
  const [sending, setSending] = useState(false);
  const [draftBody, setDraftBody] = useState(initialDraft);
  const editorWrapRef = useRef<HTMLDivElement | null>(null);
  const uploadHandleRef = useRef<((files: readonly File[]) => void) | null>(null);
  const lastCreatedChannelRef = useRef<ChannelSnapshot | null>(null);
  // Created once, by the first send or closed-channel file upload, so a retry
  // after a failed send never creates a second conversation.
  const created = useRef<Promise<ChannelSnapshot> | null>(null);
  const [locked, setLocked] = useState(false);
  useSystemBackDismiss(true, onCancel, sending);

  const conversation = useCallback((body: string) => {
    if (!created.current) {
      setLocked(true);
      created.current = onCreate(body, mode).catch((err: unknown) => {
        created.current = null;
        setLocked(false);
        throw err;
      });
    }
    return created.current;
  }, [mode, onCreate]);

  const completionContext = useMemo<LiveBlockCompletionContext>(
    () => ({
      channel: null,
      space,
      token,
      workspaces,
      localContext,
      enabled: Boolean(space),
      instanceTargetScope: "none",
      onOpenAppsForSpace,
      onEditHarnessProfile,
    }),
    [space, token, workspaces, localContext, onOpenAppsForSpace, onEditHarnessProfile],
  );

  const uploadFile = useCallback(async (
    file: File,
    options?: DocumentAttachmentUploadOptions,
  ): Promise<ChannelAttachment | null> => {
    if (!token || !space) return null;
    return await uploadDocumentAttachment(spaceVisibilityScope(space.id), token, file, options);
  }, [space, token]);

  useAttachmentDropSink({
    id: "new-conversation-drop",
    priority: 20,
    active: Boolean(space && token),
    label: "New conversation",
    onCandidates: (candidates) => {
      const files = candidates.filter((candidate) => !candidate.isDirectory).map((candidate) => candidate.file);
      if (files.length > 0) uploadHandleRef.current?.(files);
    },
  });

  useEffect(() => {
    if (typeof window === "undefined" || !space || !token) return;
    const onPaste = (event: ClipboardEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role='textbox']")) return;
      const files = extractTransferFiles(event.clipboardData);
      if (files.length === 0) return;
      event.preventDefault();
      uploadHandleRef.current?.(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [space, token]);

  const focusEditorEnd = useCallback(() => {
    const el = editorWrapRef.current?.querySelector<HTMLElement & { composerField?: ComposerField }>(
      "[data-live-block-editor]",
    );
    if (!el) return;
    el.focus();
    const field = el.composerField;
    if (field) {
      const end = field.value.length;
      field.setSelectionRange(end, end);
    }
  }, []);

  const handlePaperCanvasClick = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    if (
      target?.closest(
        "[data-live-block-editor-wrap], a, button, input, textarea, select, [role='button'], [role='link'], [role='menu'], [role='listbox'], [role='dialog']",
      )
    ) {
      return;
    }
    focusEditorEnd();
  }, [focusEditorEnd]);

  const commitDraft = useCallback(async (body: string, meta: LiveBlockCommitMeta) => {
    const trimmed = body.trim();
    const attachments = meta.attachments ? [...meta.attachments] : [];
    if (!trimmed && attachments.length === 0) return;
    const seamlessPromote = meta.reason === "pause" || meta.reason === "keepup";
    const commitPlan = liveInsertCommitStart(seamlessPromote);
    setSending(true);
    try {
      const ch = await conversation(trimmed || attachments[0]?.name || "New conversation");
      lastCreatedChannelRef.current = ch;
      const snapshot = await prepareNewConversationSendSnapshot({
        channelId: ch.id,
        spaceId: space?.id,
        body,
        attachments,
        selections: meta.selections,
        launch: meta.launch,
        pendingLaunch: meta.pendingLaunch,
      });
      const committedId = await onSend(
        ch,
        snapshot,
        !commitPlan.dismissEditorNow || commitPlan.silentPending
          ? { deferChannelSwitch: !commitPlan.dismissEditorNow, silentPending: commitPlan.silentPending }
          : undefined,
      );
      return committedId ?? null;
    } finally {
      setSending(false);
    }
  }, [conversation, onSend, space]);

  const handleEditorCancel = useCallback(() => {
    const createdChannel = lastCreatedChannelRef.current;
    if (liveInsertNewConversationCancelAction(Boolean(createdChannel)) === "activate_created" && createdChannel && onActivateCreatedChannel) {
      onActivateCreatedChannel(createdChannel);
      return;
    }
    onCancel();
  }, [onActivateCreatedChannel, onCancel]);

  const modeLabel = mode === "closed"
    ? "Closed: only people you add can see it"
    : "Open: everyone in the Space can see it";
  const ModeIcon = mode === "closed" ? Lock : LockOpen;
  const headingLabel = draftBody.trim() ? automaticConversationName(draftBody) : "New conversation";

  return (
    <section className="app-message-surface relative flex min-w-0 flex-1 flex-col overflow-hidden bg-card" data-testid="new-conversation">
      {!companion && (
        <DraftChannelHeaderBar
          mode={mode}
          modeLabel={modeLabel}
          headingLabel={headingLabel}
          hasDraftText={Boolean(draftBody.trim())}
          disabled={locked || sending}
          detailsOpen={detailsOpen}
          presenceLabel={presenceLabel}
          onToggleMode={() => setMode(mode === "closed" ? "open" : "closed")}
          onToggleDetails={onToggleDetails}
          onOpenSearch={onOpenSearch}
        />
      )}
      <div className="app-message-timeline-frame @container/doc-surface relative flex min-h-0 flex-1 flex-col bg-card">
        <div
          className="app-message-timeline min-h-0 flex-1 cursor-text overflow-y-auto bg-card"
          onClick={handlePaperCanvasClick}
        >
          <div className={cn(!companion && TIMELINE_TOP_PADDING_CLASS_NAME, !companion && DOCUMENT_COLUMN_CLASS_NAME, companion && "pt-2")}>
            {companion && (
              <div className="mb-4 px-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[15px] font-semibold tracking-[-0.01em] text-foreground">
                    Ask about this page
                  </p>
                  <button
                    type="button"
                    title={modeLabel}
                    aria-label={modeLabel}
                    disabled={locked || sending}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => setMode(mode === "closed" ? "open" : "closed")}
                    className="flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
                  >
                    <ModeIcon className="size-3.5" />
                  </button>
                </div>
                <p className="mt-1 text-[13px] leading-[1.55] text-muted-foreground">
                  Your Agents read the page as you see it. Select text on it to ask about that part.
                </p>
              </div>
            )}
            <div className={cn(companion ? "px-4 py-2" : cn(MESSAGE_ROW_CLASS_NAME, MESSAGE_ROW_HEADED_CLASS_NAME))}>
              <div ref={editorWrapRef} className={MESSAGE_COLUMN_CLASS_NAME}>
                {!companion && (
                  <div className="mb-2 flex items-center md:hidden">
                    <button
                      type="button"
                      aria-label={modeLabel}
                      disabled={locked || sending}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => setMode(mode === "closed" ? "open" : "closed")}
                      data-testid="mobile-new-conversation-visibility"
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-muted/60 px-3 py-1 text-xs font-medium text-foreground/85 transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50"
                    >
                      {mode === "closed" ? <Lock className="size-3.5" aria-hidden="true" /> : <Hash className="size-3.5" aria-hidden="true" />}
                      <span>{mode === "closed" ? "Private" : "Open"}</span>
                    </button>
                  </div>
                )}
                {error && <p className="mb-3 text-sm font-medium text-destructive">{error}</p>}
                <LiveBlockEditor
                  key="new-conversation"
                  draftId="new-conversation"
                  mode="insert"
                  startsConversation
                  ariaLabel="What should happen"
                  placeholder="Write, or @agent…"
                  autoFocus={autoFocus}
                  initialBody={initialDraft}
                  initialCaret={initialDraft ? { kind: "end" } : { kind: "start" }}
                  initialDirty={false}
                  uploadHandleRef={uploadHandleRef}
                  completion={completionContext}
                  onBodyChange={setDraftBody}
                  onUploadFile={uploadFile}
                  onUploadImage={uploadFile}
                  onCommit={commitDraft}
                  onEditBoundBlock={onEditBoundBlock
                    ? (blockId, body, meta) => {
                        const ch = lastCreatedChannelRef.current;
                        if (ch) return onEditBoundBlock(ch, blockId, body, meta);
                      }
                    : undefined}
                  onReleaseBoundBlock={() => {
                    const ch = lastCreatedChannelRef.current;
                    if (ch && onActivateCreatedChannel) onActivateCreatedChannel(ch);
                  }}
                  onCancel={handleEditorCancel}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
      {allowance && space && (
        <div className="shrink-0 px-4 pb-3">
          <SpaceAllowanceNotice spaceId={space.id} token={token} userId={allowance.userId}
            onOpenBilling={allowance.onOpenBilling} />
        </div>
      )}
    </section>
  );
}
