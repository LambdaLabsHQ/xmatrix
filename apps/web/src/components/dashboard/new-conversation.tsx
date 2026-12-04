"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Hash, Lock, LockOpen, X } from "lucide-react";
import {
  spaceVisibilityScope,
  type ChannelAttachment,
  type ChannelSnapshot,
  type SerializedSpace,
  type SerializedWorkspace,
} from "@xmatrix/protocol";
import { cn } from "@/lib/utils";
import { useAgentRegistrationCatalog } from "./agent-capability-select";
import { extractTransferFiles } from "./composer-attachment-drop";
import { useAttachmentDropSink } from "./composer-attachment-drop-zone";
import type { ComposerField } from "./composer-editor";
import { invocationSelectionsEnvelope } from "./composer-invocation-bindings";
import { Face } from "./face";
import { sentPictures } from "./inline-attachments";
import {
  LazyLiveBlockEditor as LiveBlockEditor,
  type LiveBlockCommitMeta,
  type LiveBlockCompletionContext,
  type LiveBlockPromotionHandoff,
} from "./lazy-live-block-editor";
import type { MentionLocalContext } from "./mention-complete";
import {
  CHANNEL_HEADER_BAR_CLASS_NAME,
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
 * A new conversation is a blank WYSIWYG paper document with no boxed input bar.
 * Writing on the paper creates it on first commit (pause auto-commit or ⌘/Ctrl+Enter),
 * Jev routes that first block as usual, and xMatrix names and summarises the
 * conversation from what it is about.
 */
export function NewConversation({
  space, token, workspaces, localContext, autoFocus, onCreate, onSend, onPromoteFirstBlock, onCancel, onOpenAppsForSpace,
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
  onSend: (channel: ChannelSnapshot, snapshot: ComposerSendSnapshot) => Promise<string | null | void>;
  onPromoteFirstBlock?: (channelId: string, blockId: string, handoff?: LiveBlockPromotionHandoff) => void;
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
  const [draftBody, setDraftBody] = useState(initialDraft);
  const [hasAttachments, setHasAttachments] = useState(false);
  const editorWrapRef = useRef<HTMLDivElement | null>(null);
  const uploadHandleRef = useRef<((files: readonly File[]) => void) | null>(null);
  const lastCreatedChannelIdRef = useRef<string | null>(null);
  // Created once, by the first send or closed-channel file upload, so a retry
  // after a failed send never creates a second conversation.
  const created = useRef<Promise<ChannelSnapshot> | null>(null);
  const [locked, setLocked] = useState(false);
  useSystemBackDismiss(true, onCancel, sending);

  const registrationCatalog = useAgentRegistrationCatalog(
    space?.id ?? "",
    token ?? "",
    Boolean(space?.id && token),
  );
  const starterHarnesses = useMemo(() => {
    const registrations = registrationCatalog.data?.registrations ?? [];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const reg of registrations) {
      if (reg.state === "disabled") continue;
      const harness = reg.key?.harness?.trim();
      if (!harness || seen.has(harness)) continue;
      seen.add(harness);
      list.push(harness);
      if (list.length >= 4) break;
    }
    return list;
  }, [registrationCatalog.data?.registrations]);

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
    setHasAttachments(true);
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

  const seedStarter = useCallback((tokenText: string) => {
    const next = `${tokenText} `;
    setDraftBody(next);
    const el = editorWrapRef.current?.querySelector<HTMLElement & { composerField?: ComposerField }>(
      "[data-live-block-editor]",
    );
    if (el?.composerField) {
      el.composerField.value = next;
      el.composerField.setSelectionRange(next.length, next.length);
      el.composerField.focus();
    }
  }, []);

  const commitDraft = useCallback(async (body: string, meta: LiveBlockCommitMeta) => {
    const trimmed = body.trim();
    const attachments = meta.attachments ? [...meta.attachments] : [];
    if (!trimmed && attachments.length === 0) return;
    setSending(true);
    try {
      const ch = await conversation(trimmed || attachments[0]?.name || "New conversation");
      lastCreatedChannelIdRef.current = ch.id;
      const normalized = attachments.length > 0 && body.includes("](attachment:")
        ? sentPictures(
            { body, selections: meta.selections ? [...meta.selections] : [] },
            (ref) => {
              const at = attachments.findIndex((item) => item.id === ref);
              return at < 0 ? undefined : at + 1;
            },
          )
        : { body, selections: meta.selections ? [...meta.selections] : [] };
      const invocationSelections = normalized.selections.length && space
        ? await invocationSelectionsEnvelope(normalized.body, normalized.selections, space.id)
        : undefined;
      const committedId = await onSend(ch, {
        body: normalized.body,
        rawText: normalized.body,
        channelId: ch.id,
        attachments,
        ...(invocationSelections ? { invocationSelections } : {}),
      });
      return committedId ?? null;
    } finally {
      setSending(false);
    }
  }, [conversation, onSend, space]);

  const modeLabel = mode === "closed"
    ? "Closed: only people you add can see it"
    : "Open: everyone in the Space can see it";
  const ModeIcon = mode === "closed" ? Lock : LockOpen;
  const isDraftEmpty = draftBody.trim().length === 0 && !hasAttachments;
  const isApplePlatform = typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/iu.test(navigator.platform || navigator.userAgent);
  const pasteHint = isApplePlatform ? "⌘V to paste images" : "Ctrl+V to paste images";

  return (
    <section className="app-message-surface relative flex min-w-0 flex-1 flex-col overflow-hidden bg-card" data-testid="new-conversation">
      {!companion && (
        <div
          className={CHANNEL_HEADER_BAR_CLASS_NAME}
          style={{ alignItems: "flex-start", height: "auto", minHeight: 0 }}
        >
          <div className="min-w-0 flex-1">
            <div className="group flex max-w-full items-center gap-1 text-[18px] font-black leading-none md:text-[18px]">
              <button
                type="button"
                title={modeLabel}
                aria-label={modeLabel}
                disabled={locked || sending}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => setMode(mode === "closed" ? "open" : "closed")}
                className="-ml-1 flex size-7 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
              >
                {mode === "closed" ? <Lock className="size-5" aria-hidden="true" /> : <Hash className="size-5" aria-hidden="true" />}
              </button>
              <span className="truncate">New conversation</span>
            </div>
          </div>
          <div className="app-channel-header-actions flex shrink-0 items-center gap-1">
            <button
              type="button"
              disabled={locked || sending}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setMode(mode === "closed" ? "open" : "closed")}
              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
            >
              <span>{mode === "closed" ? "Private" : "Open"}</span>
            </button>
            <button
              type="button"
              title="Close"
              aria-label="Close"
              onMouseDown={(event) => event.preventDefault()}
              onClick={onCancel}
              disabled={sending}
              className="flex size-8 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}
      <div className="app-message-timeline-frame @container/doc-surface relative flex min-h-0 flex-1 flex-col bg-card">
        <div className="app-message-timeline min-h-0 flex-1 overflow-y-auto bg-card">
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
                  ariaLabel="What should happen"
                  placeholder="Write to start, or @agent…"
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
                  onPromotedToBlock={(blockId, handoff) => {
                    const chId = lastCreatedChannelIdRef.current;
                    if (chId) onPromoteFirstBlock?.(chId, blockId, handoff);
                  }}
                  onCancel={onCancel}
                />
                {!companion && isDraftEmpty && (
                  <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground" data-testid="new-conversation-starters">
                    {starterHarnesses.map((harness) => (
                      <button
                        key={harness}
                        type="button"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => seedStarter(`@${harness}`)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-muted/60 px-2.5 py-1 text-xs font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <Face
                          of={{ kind: "agent", name: harness, harness }}
                          size="xs"
                          shape="circle"
                          glass={false}
                          className="size-4! pointer-events-none rounded-full [&_.identity-avatar-face]:!size-4"
                        />
                        <span>@{harness}</span>
                      </button>
                    ))}
                    {starterHarnesses.length > 0 && (
                      <button
                        type="button"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => seedStarter("@auto")}
                        className="inline-flex items-center gap-1.5 rounded-full bg-muted/60 px-2.5 py-1 text-xs font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <span>@auto</span>
                      </button>
                    )}
                    <span className="ml-auto hidden text-[11px] text-muted-foreground/70 md:inline">
                      {pasteHint}
                    </span>
                  </div>
                )}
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
