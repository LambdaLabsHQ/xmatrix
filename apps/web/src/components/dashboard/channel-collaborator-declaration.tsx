"use client";

import { memo, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  channelPresenceInstances,
  collaboratorFactsFromInstances,
  describeCollaboratorAction,
  diffCollaboratorDeclarations,
  formatCollaboratorDeclaration,
  parseCollaboratorDeclaration,
  WEB_PROXY_ROUTES,
  type AgentRegistrationSummary,
  type CollaboratorDeclarationParseError,
  type CollaboratorFact,
  type CollaboratorMachineInfo,
  type CollaboratorReconcileAction,
  type CollaboratorReconcileResponse,
  type LiveChannel,
} from "@xmatrix/protocol";
import { Loader2, Plus, Square } from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { errorFromResponse, xmatrixRawResponse } from "@/lib/query/api-client";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import {
  applyCollaboratorCompletion,
  resolveCollaboratorCompletion,
  type CollaboratorCompletionCandidate,
} from "./collaborator-declaration-completion";
import { Face } from "./face";

export interface CollaboratorDraftPreview {
  readonly dirty: boolean;
  readonly actions: readonly CollaboratorReconcileAction[];
  readonly errors: readonly CollaboratorDeclarationParseError[];
  readonly summaries: readonly string[];
}

/** Pure diff preview for the Collaborator Declaration Block while editing. */
export function collaboratorDraftPreview(
  currentFacts: readonly CollaboratorFact[],
  draftText: string,
): CollaboratorDraftPreview {
  const parsed = parseCollaboratorDeclaration(draftText);
  if (parsed.errors.length > 0) {
    return { dirty: true, actions: [], errors: parsed.errors, summaries: [] };
  }
  const diff = diffCollaboratorDeclarations(currentFacts, parsed.facts);
  if (diff.errors.length > 0) {
    return { dirty: true, actions: [], errors: diff.errors, summaries: [] };
  }
  return {
    dirty: diff.actions.length > 0,
    actions: diff.actions,
    errors: [],
    summaries: diff.actions.map(describeCollaboratorAction),
  };
}

/** Caret offset at the end of the clicked declaration line, for zero-jump in-place editing. */
export function collaboratorCaretForLine(text: string, lineIndex?: number): number {
  if (lineIndex === undefined || lineIndex < 0) return text.length;
  const lines = text.split("\n");
  if (lineIndex >= lines.length) return text.length;
  let offset = 0;
  for (let i = 0; i < lineIndex; i += 1) {
    offset += lines[i]!.length + 1;
  }
  return offset + lines[lineIndex]!.length;
}

/** Map declaration facts onto the shared Face status vocabulary. */
function faceStatusForFact(fact: CollaboratorFact): string {
  if (fact.working) return "busy";
  if (fact.rest === "waking") return "waking";
  if (fact.rest === "sleeping" || fact.rest === "interrupted" || fact.rest === "wake_failed") {
    return fact.rest;
  }
  if (fact.status === "online" || fact.status === "idle" || fact.status === "busy" || fact.status === "waiting") {
    return fact.status;
  }
  return fact.status || "offline";
}

function faceTitleForFact(fact: CollaboratorFact): string {
  if (fact.working) return "Working";
  if (fact.rest) return `Resting (${fact.rest})`;
  return fact.status || "online";
}

export interface ChannelCollaboratorDeclarationProps {
  readonly channel: LiveChannel;
  readonly spaceId?: string | null;
  readonly token: string | null;
  readonly canEdit: boolean;
  readonly machines?: readonly CollaboratorMachineInfo[];
  readonly registrations?: readonly AgentRegistrationSummary[];
  readonly compactLayout?: boolean;
  /** "rail" embeds the buffered declarative editor inside the Collaborators side rail / mobile sheet. */
  readonly variant?: "document" | "rail";
  readonly startEditing?: boolean;
  readonly initialAppendNewLine?: boolean;
  readonly onEditingDone?: () => void;
}

/**
 * Pure-functional Collaborator Declaration Block (`Runtime = f(Doc)`).
 *
 * Renders the Channel's single authoritative collaborator slot list at the top
 * of the document. Clicking opens inline declaration editing; blur or `⌘/Ctrl+Enter`
 * evaluates `diff(prevFacts, nextFacts)` atomically against Hub. Interrupt stays
 * a direct instantaneous action that never mutates the declaration text.
 */
export const ChannelCollaboratorDeclaration = memo(function ChannelCollaboratorDeclaration({
  channel,
  spaceId,
  token,
  canEdit,
  machines,
  registrations,
  compactLayout = false,
  variant = "document",
  startEditing = false,
  initialAppendNewLine = false,
  onEditingDone,
}: ChannelCollaboratorDeclarationProps) {
  const liveInstances = channelPresenceInstances(channel.presence);
  const currentFacts = useMemo(
    () => collaboratorFactsFromInstances(liveInstances, machines),
    [liveInstances, machines],
  );
  const canonicalText = useMemo(
    () => formatCollaboratorDeclaration(currentFacts),
    [currentFacts],
  );

  const initialDraft = startEditing
    ? (initialAppendNewLine && canonicalText.length > 0 ? `${canonicalText}\n` : canonicalText)
    : "";
  const [editing, setEditing] = useState(startEditing);
  const [draftText, setDraftText] = useState(initialDraft);
  const [cursorPos, setCursorPos] = useState(initialDraft.length);
  const [completionDismissed, setCompletionDismissed] = useState(false);
  const [activeCompletionIndex, setActiveCompletionIndex] = useState(0);
  const [reconciling, setReconciling] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [interruptingId, setInterruptingId] = useState<string | null>(null);
  const composingRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const initialFocusDoneRef = useRef(false);

  useLayoutEffect(() => {
    if (!startEditing || initialFocusDoneRef.current) return;
    const el = textareaRef.current;
    if (!el) return;
    initialFocusDoneRef.current = true;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [startEditing]);

  const preview = useMemo(
    () => (editing ? collaboratorDraftPreview(currentFacts, draftText) : null),
    [editing, currentFacts, draftText],
  );
  const completion = useMemo(
    () =>
      editing && !completionDismissed
        ? resolveCollaboratorCompletion(draftText, cursorPos, {
            registrations,
            machines,
            liveInstances,
          })
        : null,
    [editing, completionDismissed, draftText, cursorPos, registrations, machines, liveInstances],
  );
  const clampedCompletionIndex = completion
    ? Math.min(activeCompletionIndex, completion.candidates.length - 1)
    : 0;

  useLayoutEffect(() => {
    if (!editing) return;
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [editing, draftText]);

  const openEditor = (options?: { readonly lineIndex?: number; readonly appendNewLine?: boolean }) => {
    if (!canEdit || reconciling) return;
    const nextDraft = options?.appendNewLine && canonicalText.length > 0
      ? `${canonicalText}\n`
      : canonicalText;
    const nextCaret = options?.appendNewLine
      ? nextDraft.length
      : collaboratorCaretForLine(nextDraft, options?.lineIndex);
    setDraftText(nextDraft);
    setCursorPos(nextCaret);
    setCompletionDismissed(false);
    setActiveCompletionIndex(0);
    setSubmitError(null);
    setEditing(true);
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(nextCaret, nextCaret);
    });
  };

  const acceptCompletion = (candidate: CollaboratorCompletionCandidate) => {
    if (!completion) return;
    const applied = applyCollaboratorCompletion(draftText, completion, candidate);
    setDraftText(applied.value);
    setCursorPos(applied.cursor);
    setCompletionDismissed(false);
    setActiveCompletionIndex(0);
    if (submitError) setSubmitError(null);
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(applied.cursor, applied.cursor);
    });
  };

  const cancelEditor = () => {
    setEditing(false);
    setSubmitError(null);
    onEditingDone?.();
  };

  const commitDeclaration = async () => {
    if (!editing || reconciling || !token) return;
    const evaluation = collaboratorDraftPreview(currentFacts, draftText);
    if (evaluation.errors.length > 0) {
      setSubmitError(evaluation.errors[0]!.message);
      return;
    }
    if (!evaluation.dirty) {
      setEditing(false);
      setSubmitError(null);
      onEditingDone?.();
      return;
    }
    setReconciling(true);
    setSubmitError(null);
    try {
      const response = await xmatrixRawResponse(
        WEB_PROXY_ROUTES.channel_collaborators_reconcile(channel.id),
        {
          method: "POST",
          cache: "no-store",
          headers: {
            Authorization: `Bearer ${token}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            declaration: draftText,
            requestId: crypto.randomUUID(),
          }),
        },
      );
      const payload = (await response.json().catch(() => null)) as
        | (CollaboratorReconcileResponse & { error?: string })
        | null;
      if (!response.ok) {
        setSubmitError(payload?.error || (await errorFromResponse(response)).message);
        return;
      }
      const failed = payload?.applied?.find((item) => item.status === "error");
      if (failed) {
        setSubmitError(failed.detail || `${failed.kind} ${failed.target} failed`);
        return;
      }
      setEditing(false);
      setSubmitError(null);
      onEditingDone?.();
    } catch (error: unknown) {
      setSubmitError(userErrorMessage(error, "That didn't work"));
    } finally {
      setReconciling(false);
    }
  };

  const handleInterrupt = async (fact: CollaboratorFact) => {
    if (!token || !spaceId || !fact.instanceId || interruptingId === fact.instanceId) return;
    setInterruptingId(fact.instanceId);
    setSubmitError(null);
    try {
      const url = `/api/xmatrix/agent-instances/${encodeURIComponent(fact.instanceId)}/interrupt?spaceId=${encodeURIComponent(spaceId)}&channelId=${encodeURIComponent(channel.id)}`;
      const response = await xmatrixRawResponse(url, {
        method: "POST",
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({}),
      });
      if (!response.ok) {
        setSubmitError((await errorFromResponse(response)).message);
      }
    } catch (error: unknown) {
      setSubmitError(userErrorMessage(error, "That didn't work"));
    } finally {
      setInterruptingId((prev) => (prev === fact.instanceId ? null : prev));
    }
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (composingRef.current || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (completion && completion.candidates.length > 0) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveCompletionIndex((prev) => (prev + 1) % completion.candidates.length);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveCompletionIndex(
          (prev) => (prev - 1 + completion.candidates.length) % completion.candidates.length,
        );
        return;
      }
      if (event.key === "Tab" || (event.key === "Enter" && !event.metaKey && !event.ctrlKey && !event.shiftKey)) {
        event.preventDefault();
        const chosen = completion.candidates[clampedCompletionIndex];
        if (chosen) acceptCompletion(chosen);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setCompletionDismissed(true);
        return;
      }
    }
    if (event.key === "Escape") {
      event.preventDefault();
      cancelEditor();
      return;
    }
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void commitDeclaration();
    }
  };

  if (currentFacts.length === 0 && !editing) {
    return null;
  }

  const isRail = variant === "rail";
  const insetClass = isRail
    ? ""
    : compactLayout
      ? "px-4"
      : "px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]";
  // Grow with the declaration; never jump from a fixed 2-row well.
  const rowCount = Math.max(1, draftText.split(/\r?\n/u).length);

  return (
    <section
      aria-label="Collaborators declaration"
      data-testid="channel-collaborator-declaration"
      className={cn(insetClass, !isRail && "mb-3")}
    >
      <div className="text-xs">
        {!isRail && (
          <div className="mb-0.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground/70">
            <span className="font-medium">Collaborators</span>
            {reconciling ? (
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <AnimatedIcon icon={Loader2} className="size-3 animate-spin" aria-hidden="true" />
                Reconciling…
              </span>
            ) : !editing && canEdit && currentFacts.length > 0 ? (
              <button
                type="button"
                onClick={() => openEditor({ appendNewLine: true })}
                title="Add collaborator"
                aria-label="Add collaborator"
                data-testid="channel-collaborators-add-trigger"
                className="inline-flex items-center gap-0.5 text-muted-foreground/75 transition-colors hover:text-foreground"
              >
                <Plus className="size-3" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        )}

        {editing ? (
          <div>
            <div className="relative">
              <textarea
                ref={textareaRef}
                value={draftText}
                rows={rowCount}
                spellCheck={false}
                disabled={reconciling}
                aria-label="Collaborators declaration"
                placeholder='@antigravity  machine:srv  model:opus  goal:"..."'
                data-testid="channel-collaborators-textarea"
                className="app-paper-inline-field block w-full resize-none overflow-hidden border-0 bg-transparent p-0 font-mono text-[12px] leading-6 text-foreground outline-none placeholder:text-muted-foreground/50"
                onChange={(event) => {
                  setDraftText(event.target.value);
                  setCursorPos(event.target.selectionStart ?? event.target.value.length);
                  setCompletionDismissed(false);
                  setActiveCompletionIndex(0);
                  if (submitError) setSubmitError(null);
                }}
                onSelect={(event) => {
                  setCursorPos(event.currentTarget.selectionStart ?? event.currentTarget.value.length);
                }}
                onCompositionStart={() => {
                  composingRef.current = true;
                }}
                onCompositionEnd={(event) => {
                  composingRef.current = false;
                  setCursorPos(event.currentTarget.selectionStart ?? event.currentTarget.value.length);
                }}
                onKeyDown={handleKeyDown}
                onBlur={() => {
                  // Buffered reconcile on blur / ⌘↵ is intentional: declaration
                  // is not live-as-you-type; Hub applies an atomic diff.
                  if (composingRef.current || reconciling) return;
                  void commitDeclaration();
                }}
              />
              {completion && completion.candidates.length > 0 && (
                <PaperPopover
                  role="listbox"
                  aria-label="Collaborator declaration suggestions"
                  data-testid="channel-collaborators-completion"
                  className="absolute left-0 top-full z-20 mt-1 max-h-44 w-full max-w-sm"
                >
                  {completion.candidates.map((candidate, idx) => {
                    const active = idx === clampedCompletionIndex;
                    return (
                      <button
                        key={candidate.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onMouseDown={(event) => {
                          event.preventDefault();
                          acceptCompletion(candidate);
                        }}
                        onMouseEnter={() => setActiveCompletionIndex(idx)}
                        className="flex w-full items-center justify-between gap-3 px-3 py-1.5 text-left font-mono text-[12px]"
                      >
                        <span className="truncate font-medium">{candidate.label}</span>
                        {candidate.description && (
                          <span className="truncate font-sans text-[11px] text-muted-foreground">
                            {candidate.description}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </PaperPopover>
              )}
            </div>
            {preview && preview.summaries.length > 0 && (
              <div
                className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-muted-foreground"
                data-testid="channel-collaborators-diff-preview"
              >
                {preview.summaries.map((summary, idx) => (
                  <span
                    key={`${idx}:${summary}`}
                    className="font-mono text-[11px] text-foreground/70"
                  >
                    {summary}
                  </span>
                ))}
              </div>
            )}
            {isRail && (
              <div className="mt-1.5 flex items-center justify-end gap-2.5 text-[11px] text-muted-foreground">
                {reconciling && (
                  <span className="mr-auto inline-flex items-center gap-1">
                    <AnimatedIcon icon={Loader2} className="size-3 animate-spin" aria-hidden="true" />
                    Reconciling…
                  </span>
                )}
                <button
                  type="button"
                  disabled={reconciling}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    cancelEditor();
                  }}
                  className="text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={reconciling}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    void commitDeclaration();
                  }}
                  className="font-medium text-foreground transition-colors hover:text-primary disabled:opacity-50"
                >
                  Apply
                </button>
              </div>
            )}
            {preview && preview.errors.length > 0 && !(completion && completion.candidates.length > 0) && (
              <p className="mt-1 text-[11px] text-destructive" role="alert">
                Line {preview.errors[0]!.line}: {preview.errors[0]!.message}
              </p>
            )}
          </div>
        ) : (
          <div
            role={canEdit ? "button" : undefined}
            tabIndex={canEdit ? 0 : undefined}
            onClick={canEdit ? () => openEditor() : undefined}
            onKeyDown={canEdit ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openEditor();
              }
            } : undefined}
            className={cn("font-mono text-[12px] leading-6", canEdit && "cursor-text")}
            data-testid="channel-collaborators-edit-trigger"
          >
            {currentFacts.map((fact, lineIndex) => {
              const line = formatCollaboratorDeclaration([fact]);
              const showInterrupt = Boolean(canEdit && fact.working && fact.instanceId && spaceId);
              const isInterrupting = interruptingId === fact.instanceId;
              const registration = registrations?.find((entry) => entry.displayName === fact.agent
                || entry.key.harness === fact.agent);
              return (
                <div
                  key={fact.instanceId || `${fact.agent}:${fact.ordinal}`}
                  onClick={canEdit ? (event) => {
                    event.stopPropagation();
                    openEditor({ lineIndex });
                  } : undefined}
                  className="flex min-h-6 items-start justify-between gap-2"
                  data-collaborator-slot={`${fact.agent}:${fact.ordinal}`}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-2">
                    <Face
                      of={{
                        kind: "agent",
                        name: fact.agent,
                        harness: registration?.key.harness ?? fact.agent,
                        id: fact.instanceId || undefined,
                      }}
                      status={faceStatusForFact(fact)}
                      title={faceTitleForFact(fact)}
                      size="xs"
                      shape="circle"
                      showKindBadge={false}
                      glass={false}
                      className="mt-0.5 shrink-0"
                    />
                    <span className="min-w-0 flex-1 whitespace-pre-wrap break-words text-foreground/90">
                      {line}
                    </span>
                  </div>
                  {showInterrupt && (
                    <button
                      type="button"
                      disabled={isInterrupting}
                      onClick={(event) => {
                        event.stopPropagation();
                        void handleInterrupt(fact);
                      }}
                      title={`Interrupt @${fact.agent}:${fact.ordinal}`}
                      aria-label={`Interrupt @${fact.agent}:${fact.ordinal}`}
                      data-testid="channel-collaborator-interrupt"
                      className="inline-flex h-6 shrink-0 items-center gap-1 px-1 font-sans text-[11px] font-medium text-muted-foreground hover:text-destructive"
                    >
                      {isInterrupting
                        ? <AnimatedIcon icon={Loader2} className="size-3 animate-spin" aria-hidden="true" />
                        : <Square className="size-2.5 fill-current" aria-hidden="true" />}
                      <span>Interrupt</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {submitError && (
          <p className="mt-1 text-[11px] text-destructive" role="alert" data-testid="channel-collaborators-error">
            {submitError}
          </p>
        )}
      </div>
    </section>
  );
});
