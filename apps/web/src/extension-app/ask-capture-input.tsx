"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowUp, Loader2, PlugZap } from "lucide-react";
import type { SerializedSpace } from "@xmatrix/protocol";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import {
  handleComposerTextareaKeyDown,
  useComposerCompletion,
} from "@/components/dashboard/composer-completion";
import { RotatingComposerHint } from "@/components/dashboard/composer-hint-display";
import {
  composerSendDraft,
  selectComposerReference,
  updateComposerInvocationDraft,
  type ComposerInvocationDraft,
  type ComposerReferenceBinding,
} from "@/components/dashboard/composer-invocation-bindings";
import type { ComposerField } from "@/components/dashboard/editor-mention-decorations";
import { ErrorSlip } from "@/components/ui/error-notice";
import type { ComposerSendSnapshot } from "@/components/dashboard/workspace-shell-message-model";
import { cn } from "@/lib/utils";

export type AskCaptureInputProps = {
  space: SerializedSpace | null;
  token: string | null;
  panelPlacement: "above" | "below";
  draftSeed: string;
  draftSeedRevision: number;
  error: string | null;
  errorAction?: ReactNode;
  ariaLabel: string;
  sendTitle: string;
  sendIcon?: ReactNode;
  boxLead?: ReactNode;
  onEscape: () => void;
  onSend: (snapshot: ComposerSendSnapshot) => Promise<void> | void;
};

function wrapTextareaField(textarea: HTMLTextAreaElement): ComposerField {
  return {
    element: textarea,
    get value() {
      return textarea.value;
    },
    set value(next: string) {
      textarea.value = next;
    },
    get selectionStart() {
      return textarea.selectionStart ?? textarea.value.length;
    },
    get selectionEnd() {
      return textarea.selectionEnd ?? textarea.value.length;
    },
    get disabled() {
      return textarea.disabled;
    },
    setSelectionRange(start: number, end: number) {
      textarea.setSelectionRange(start, end);
    },
    focus(options?: FocusOptions) {
      textarea.focus(options);
    },
    blur() {
      textarea.blur();
    },
  };
}

/**
 * A floating paper sheet for the selection and its conversation picker.
 * Uses a lightweight textarea wrapped as a `ComposerField` wired to the shared
 * `@` / `[[` / `#` completion engine and rotating trigger hints.
 */
export function AskCaptureInput({
  space,
  token,
  panelPlacement,
  draftSeed,
  draftSeedRevision,
  error,
  errorAction,
  ariaLabel,
  sendTitle,
  sendIcon,
  boxLead,
  onEscape,
  onSend,
}: AskCaptureInputProps) {
  const [draft, setDraft] = useState(draftSeed);
  const [invocationDraft, setInvocationDraft] = useState<ComposerInvocationDraft | undefined>(undefined);
  const [sending, setSending] = useState(false);
  const lastSeedRevisionRef = useRef(draftSeedRevision);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fieldRef = useRef<ComposerField | null>(null);

  useEffect(() => {
    if (lastSeedRevisionRef.current === draftSeedRevision) return;
    lastSeedRevisionRef.current = draftSeedRevision;
    setDraft(draftSeed);
    setInvocationDraft(undefined);
  }, [draftSeed, draftSeedRevision]);

  const handleDraftChange = useCallback((next: string) => {
    setDraft(next);
    setInvocationDraft((current) => updateComposerInvocationDraft(current, next));
  }, []);

  const handleReferenceSelect = useCallback((nextText: string, selected: ComposerReferenceBinding) => {
    setDraft(nextText);
    setInvocationDraft((current) => selectComposerReference(current, nextText, selected));
  }, []);

  const completion = useComposerCompletion({
    draft,
    onDraftChange: handleDraftChange,
    onReferenceSelect: handleReferenceSelect,
    channel: null,
    space,
    token,
    workspaces: [],
    localContext: null,
    enabled: true,
    instanceTargetScope: "none",
    fieldRef,
    panelPlacement,
  });

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 180)}px`;
  }, [draft]);

  useEffect(() => {
    const activeElement = document.activeElement;
    const frame = window.requestAnimationFrame(() => {
      const field = fieldRef.current;
      if (!field) return;
      if (document.activeElement !== activeElement && document.activeElement !== field.element) return;
      field.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const rotatingHint = useMemo(() => ({ active: true, commands: false, channels: true }), []);
  const canSend = draft.trim().length > 0 && !sending;

  const submit = useCallback(async () => {
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      const prepared = composerSendDraft(invocationDraft, draft);
      await onSend({ body: prepared.body, attachments: [] });
    } finally {
      setSending(false);
    }
  }, [draft, invocationDraft, onSend, sending]);

  const setTextarea = useCallback((node: HTMLTextAreaElement | null) => {
    textareaRef.current = node;
    fieldRef.current = node ? wrapTextareaField(node) : null;
  }, []);

  const overlayPanel = completion.isCompletionOpen ? completion.renderOverlays() : null;

  return (
    <div className="flex w-full flex-col gap-1.5">
      {error ? (
        <div data-ask-interactive="true">
          <ErrorSlip message={error} density="compact" actions={errorAction} />
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 items-end gap-2 rounded-[12px] bg-[var(--app-panel-paper)] shadow-[0_4px_12px_rgba(32,24,16,0.12)]">
        <div
          ref={boxRef}
          data-ask-box=""
          data-panel-placement={panelPlacement}
          className={cn(
            "app-composer-box relative min-h-[3.25rem] min-w-0 flex-1 rounded-[12px] bg-transparent",
            completion.isCompletionOpen && "app-composer-box-mentions-open",
          )}
        >
          {boxLead}
          {completion.appMentions.length > 0 && (
            <div className="flex flex-wrap gap-2 border-b border-border/70 px-3 py-2">
              {completion.appMentions.map((mention) => (
                <span
                  key={`${mention.appId}:${mention.actionId || "default"}`}
                  className={cn(
                    "inline-flex max-w-full items-center gap-1.5 rounded px-2 py-1 text-xs font-bold",
                    mention.status === "available"
                      ? "bg-primary/10 text-primary"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  <PlugZap className="size-3.5 shrink-0" />
                  <span className="truncate">
                    {mention.appName}
                    {mention.actionLabel ? `: ${mention.actionLabel}` : ""}
                  </span>
                </span>
              ))}
            </div>
          )}
          {panelPlacement === "above" && overlayPanel}
          <div className="flex min-w-0 items-end gap-2 py-1.5 pr-2 pl-5">
            <div className="relative min-w-0 flex-1">
              <textarea
                ref={setTextarea}
                rows={1}
                value={draft}
                disabled={sending}
                aria-label={ariaLabel}
                onChange={(event) => {
                  handleDraftChange(event.target.value);
                  if (fieldRef.current) completion.syncCursor(fieldRef.current);
                }}
                onSelect={() => {
                  if (fieldRef.current) completion.syncCursor(fieldRef.current);
                }}
                onClick={() => {
                  if (fieldRef.current) completion.syncCursor(fieldRef.current);
                }}
                onBlur={() => {
                  window.setTimeout(() => {
                    if (!boxRef.current?.isConnected) return;
                    const activeEl = document.activeElement;
                    if (
                      activeEl &&
                      (boxRef.current.contains(activeEl)
                        || activeEl.closest(".app-mention-suggestions, [data-testid='composer-reference-suggestions'], [role='listbox']"))
                    ) {
                      return;
                    }
                    completion.setCursor(-1);
                  }, 0);
                }}
                onKeyDown={(event) => {
                  handleComposerTextareaKeyDown(event, {
                    handleCompletionKeyDown: completion.handleCompletionKeyDown,
                    onSend: () => void submit(),
                    onEscape,
                  });
                }}
                className="block min-h-9 w-full resize-none border-0 bg-transparent px-0 py-1.5 text-sm leading-6 text-foreground shadow-none outline-none focus-visible:ring-0 sm:min-h-11 sm:py-2 sm:text-[15px]"
              />
              {draft.length === 0 && (
                <div className="pointer-events-none absolute inset-0 flex items-center py-1.5 sm:py-2">
                  <RotatingComposerHint {...rotatingHint} />
                </div>
              )}
            </div>
            <button
              type="button"
              title={sendTitle}
              aria-label={sendTitle}
              disabled={!canSend}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                if (canSend) void submit();
              }}
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors disabled:pointer-events-none disabled:*:opacity-40",
                canSend && "bg-primary text-primary-foreground hover:opacity-90",
              )}
            >
              {sending ? (
                <AnimatedIcon icon={Loader2} className="size-5 animate-spin" />
              ) : (
                sendIcon ?? <ArrowUp className="size-4" strokeWidth={2.5} />
              )}
            </button>
          </div>
          {panelPlacement === "below" && overlayPanel}
        </div>
      </div>
    </div>
  );
}
