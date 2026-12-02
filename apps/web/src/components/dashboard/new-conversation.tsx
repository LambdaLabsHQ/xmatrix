"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { Lock, LockOpen, X } from "lucide-react";
import type { ChannelAttachment, ChannelSnapshot, SerializedSpace, SerializedWorkspace } from "@xmatrix/protocol";
import { cn } from "@/lib/utils";
import { invocationSelectionsEnvelope } from "./composer-invocation-bindings";
import { LiveBlockEditor, type LiveBlockCommitMeta, type LiveBlockCompletionContext } from "./live-block-editor";
import type { MentionLocalContext } from "./mention-complete";
import { DOCUMENT_COLUMN_CLASS_NAME, MESSAGE_COLUMN_CLASS_NAME, MESSAGE_ROW_CLASS_NAME } from "./row-frames";
import { SpaceAllowanceNotice } from "./space-allowance-notice";
import { useSystemBackDismiss } from "./use-system-back";
import type { ComposerSendSnapshot } from "./workspace-shell-message-model";
import { uploadChannelAttachment } from "./workspace-shell-recovered";

/**
 * A new conversation is a blank WYSIWYG paper document with no boxed input bar.
 * Writing on the paper creates it on first commit (1.5s pause, ⌘/Ctrl+Enter,
 * double-Enter, or blur), Jev routes that first block as usual, and xMatrix
 * names and summarises the conversation from what it is about.
 */
export function NewConversation({
  space, token, workspaces, localContext, autoFocus, onCreate, onSend, onCancel, onOpenAppsForSpace,
  onEditHarnessProfile, initialDraft = "",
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
  onSend: (channel: ChannelSnapshot, snapshot: ComposerSendSnapshot) => Promise<void>;
  onCancel: () => void;
  onOpenAppsForSpace: (spaceId: string) => void;
  onEditHarnessProfile?: (harness: string) => void;
  /** Says, under the conversation, how close this Space is to having its writes refused. */
  allowance?: { userId: string; onOpenBilling?: () => void };
  /** Rendered inside the Chrome extension side panel, which provides its own bar above this surface. */
  companion?: boolean;
}) {
  const [mode, setMode] = useState<"open" | "closed">("open");
  const [sending, setSending] = useState(false);
  // Created once, by the first send or file upload, so a retry after a failed send never
  // creates a second conversation.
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

  const uploadFile = useCallback(async (file: File): Promise<ChannelAttachment | null> => {
    if (!token || !space) return null;
    try {
      return await uploadChannelAttachment(`space:${space.id}`, token, file);
    } catch {
      return null;
    }
  }, [space, token]);

  const commitDraft = useCallback(async (body: string, meta: LiveBlockCommitMeta) => {
    const trimmed = body.trim();
    const attachments = meta.attachments ? [...meta.attachments] : [];
    if (!trimmed && attachments.length === 0) return;
    setSending(true);
    try {
      const ch = await conversation(trimmed || attachments[0]?.name || "New conversation");
      const invocationSelections = meta.selections?.length && space
        ? await invocationSelectionsEnvelope(body, meta.selections, space.id)
        : undefined;
      await onSend(ch, {
        body,
        rawText: body,
        channelId: ch.id,
        attachments,
        ...(invocationSelections ? { invocationSelections } : {}),
      });
    } finally {
      setSending(false);
    }
  }, [conversation, onSend, space]);

  const modeLabel = mode === "closed"
    ? "Closed: only people you add can see it"
    : "Open: everyone in the Space can see it";
  const ModeIcon = mode === "closed" ? Lock : LockOpen;

  return (
    <section className="app-message-surface relative flex min-w-0 flex-1 flex-col overflow-hidden bg-card" data-testid="new-conversation">
      {!companion && (
        <div className="app-panel-header flex shrink-0 items-center justify-between gap-3 bg-card px-4 py-2">
          <div className="min-w-0 text-[18px] font-black leading-none">New conversation</div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              title={modeLabel}
              aria-label={modeLabel}
              disabled={locked || sending}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setMode(mode === "closed" ? "open" : "closed")}
              className="flex size-8 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
            >
              <ModeIcon className="size-4" />
            </button>
            <button
              type="button"
              title="Close"
              aria-label="Close"
              onMouseDown={(event) => event.preventDefault()}
              onClick={onCancel}
              disabled={sending}
              className="flex size-8 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto bg-card pt-4 md:pt-8">
        <div className={cn(!companion && DOCUMENT_COLUMN_CLASS_NAME)}>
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
          <div className={cn(companion ? "px-4 py-2" : cn(MESSAGE_ROW_CLASS_NAME, "py-2"))}>
            <div className={MESSAGE_COLUMN_CLASS_NAME}>
              {error && <p className="mb-3 text-sm font-medium text-destructive">{error}</p>}
              <LiveBlockEditor
                draftId="new-conversation"
                mode="insert"
                ariaLabel="What should happen"
                placeholder="Write to start, or @agent…"
                autoFocus={autoFocus}
                initialBody={initialDraft}
                initialDirty={Boolean(initialDraft.trim())}
                completion={completionContext}
                onUploadFile={uploadFile}
                onUploadImage={uploadFile}
                onCommit={commitDraft}
                onSplitAfter={commitDraft}
                onCancel={onCancel}
              />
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
