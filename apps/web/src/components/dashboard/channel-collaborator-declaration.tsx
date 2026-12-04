"use client";

import { memo, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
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
import { errorFromResponse, xmatrixRawResponse } from "@/lib/query/api-client";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import {
  applyCollaboratorCompletion,
  resolveCollaboratorCompletion,
  type CollaboratorCompletionCandidate,
} from "./collaborator-declaration-completion";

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

function statusDotClass(fact: CollaboratorFact): string {
  if (fact.working) return "bg-foreground animate-pulse";
  if (fact.status === "online" || fact.status === "idle") return "bg-foreground/70";
  if (fact.rest === "waking") return "bg-[var(--m-ink-attention,var(--accent))] animate-pulse";
  return "bg-muted-foreground/45";
}

function statusTitle(fact: CollaboratorFact): string {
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

  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState("");
  const [cursorPos, setCursorPos] = useState(0);
  const [completionDismissed, setCompletionDismissed] = useState(false);
  const [activeCompletionIndex, setActiveCompletionIndex] = useState(0);
  const [reconciling, setReconciling] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [interruptingId, setInterruptingId] = useState<string | null>(null);
  const composingRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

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

  const openEditor = () => {
    if (!canEdit || reconciling) return;
    setDraftText(canonicalText);
    setCursorPos(canonicalText.length);
    setCompletionDismissed(false);
    setActiveCompletionIndex(0);
    setSubmitError(null);
    setEditing(true);
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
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

  if (currentFacts.length === 0 && !canEdit && !editing) {
    return null;
  }

  const insetClass = compactLayout
    ? "px-4"
    : "px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]";
  const rowCount = Math.max(2, draftText.split(/\r?\n/u).length);

  return (
    <section
      aria-label="Collaborators declaration"
      data-testid="channel-collaborator-declaration"
      className={cn(insetClass, "mb-4")}
    >
      <div className="rounded-lg border border-border/55 bg-muted/25 px-3 py-2 text-xs transition-colors hover:border-border/80">
        <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground/80">
          <span className="font-medium tracking-wide uppercase">Collaborators</span>
          {reconciling ? (
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <AnimatedIcon icon={Loader2} className="size-3 animate-spin" aria-hidden="true" />
              Reconciling…
            </span>
          ) : editing ? (
            <span className="text-[11px] text-muted-foreground/75">
              Blur or ⌘↵ to apply · Esc to cancel
            </span>
          ) : canEdit ? (
            <button
              type="button"
              onClick={openEditor}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
              data-testid="channel-collaborators-edit-trigger"
            >
              {currentFacts.length === 0 ? (
                <>
                  <Plus className="size-3" aria-hidden="true" />
                  Add collaborator
                </>
              ) : (
                "Edit"
              )}
            </button>
          ) : null}
        </div>

        {editing ? (
          <div>
            <textarea
              ref={textareaRef}
              value={draftText}
              rows={rowCount}
              spellCheck={false}
              disabled={reconciling}
              placeholder='@antigravity  machine:srv  model:opus  goal:"..."'
              data-testid="channel-collaborators-textarea"
              className="w-full resize-none bg-transparent font-mono text-[12px] leading-5 text-foreground outline-none placeholder:text-muted-foreground/50"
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
                if (composingRef.current || reconciling) return;
                void commitDeclaration();
              }}
            />
            {completion && completion.candidates.length > 0 && (
              <div
                role="listbox"
                aria-label="Collaborator declaration suggestions"
                data-testid="channel-collaborators-completion"
                className="mt-1.5 max-h-44 overflow-y-auto rounded-md border border-border/70 bg-popover p-1 shadow-sm"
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
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded px-2 py-1 text-left font-mono text-[11.5px]",
                        active
                          ? "bg-foreground/10 text-foreground"
                          : "text-foreground/85 hover:bg-muted/70",
                      )}
                    >
                      <span className="truncate font-medium">{candidate.label}</span>
                      {candidate.description && (
                        <span className="truncate font-sans text-[10.5px] text-muted-foreground">
                          {candidate.description}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
            {preview && preview.summaries.length > 0 && (
              <div
                className="mt-1.5 flex flex-wrap items-center gap-1.5 border-t border-border/40 pt-1.5"
                data-testid="channel-collaborators-diff-preview"
              >
                {preview.summaries.map((summary, idx) => (
                  <span
                    key={`${idx}:${summary}`}
                    className="rounded bg-background/80 px-1.5 py-0.5 font-mono text-[11px] text-foreground/85 ring-1 ring-border/50"
                  >
                    {summary}
                  </span>
                ))}
              </div>
            )}
            {preview && preview.errors.length > 0 && (
              <p className="mt-1.5 text-[11px] text-destructive" role="alert">
                Line {preview.errors[0]!.line}: {preview.errors[0]!.message}
              </p>
            )}
          </div>
        ) : currentFacts.length > 0 ? (
          <div
            role={canEdit ? "button" : undefined}
            tabIndex={canEdit ? 0 : undefined}
            onClick={canEdit ? openEditor : undefined}
            onKeyDown={canEdit ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openEditor();
              }
            } : undefined}
            className={cn("space-y-0.5 font-mono text-[12px] leading-5", canEdit && "cursor-text")}
          >
            {currentFacts.map((fact) => {
              const line = formatCollaboratorDeclaration([fact]);
              const showInterrupt = Boolean(canEdit && fact.working && fact.instanceId && spaceId);
              const isInterrupting = interruptingId === fact.instanceId;
              return (
                <div
                  key={fact.instanceId || `${fact.agent}:${fact.ordinal}`}
                  className="group flex items-center justify-between gap-2 rounded px-1 py-0.5 hover:bg-muted/60"
                  data-collaborator-slot={`${fact.agent}:${fact.ordinal}`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      title={statusTitle(fact)}
                      className={cn("size-1.5 shrink-0 rounded-full", statusDotClass(fact))}
                    />
                    <span className="truncate whitespace-pre text-foreground/90">{line}</span>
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
                      className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-sans text-[11px] font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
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
        ) : (
          <button
            type="button"
            onClick={openEditor}
            className="w-full text-left font-mono text-[12px] text-muted-foreground/65 hover:text-muted-foreground"
          >
            No active collaborators — click to declare @antigravity, @codex, or @claude…
          </button>
        )}

        {submitError && (
          <p className="mt-1.5 text-[11px] text-destructive" role="alert" data-testid="channel-collaborators-error">
            {submitError}
          </p>
        )}
      </div>
    </section>
  );
});
