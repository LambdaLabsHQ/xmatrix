"use client";

import { useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  inferSelectedValuesFromAnswer,
  NORN_DELEGATED_NOTE,
  parseNornRequestCardMetadata,
  WEB_PROXY_ROUTES,
  type NornRequestCardMetadata,
  type NornRequestOption,
  type NornRequestResolution,
} from "@xmatrix/protocol";
import {
  ArrowUp,
  ArrowUpRight,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Circle,
  CircleDot,
  Eye,
  Forward,
  Loader2,
  MessageCircleQuestion,
  Pencil,
  Sparkles,
  Square,
  SquareCheck,
  Undo2,
  User,
  X,
} from "lucide-react";

import { AskCard, AskError, HandleInSidePanelButton, type AskCardVisualState } from "./ask-card";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { userErrorMessage } from "@/lib/user-facing-error";
import { useXMatrixQueryFetch } from "@/lib/query/use-query-fetch";
import { errorFromResponse } from "@/lib/query/api-client";
import { actionClass } from "@/components/ui/action-tone";
import { cn } from "@/lib/utils";
import { useNornRequest } from "./page-reference-chip";

/**
 * A live-document Redex Block backed by a Norn request (docs/architecture/norn-host.md).
 *
 * Symmetric across Human and Agent holders:
 * - Open (Human): structured paper option rows (single/multi-select, descriptions,
 *   recommendations, inline previews, freeform "Other", delegate/decline).
 * - Evaluating (Agent): carries the active Agent's solid live cursor right on the
 *   card and shows the options being weighed.
 * - Settled (Normal Form): stays on the document with chosen option(s) highlighted,
 *   clear Human vs AI attribution, unselected alternatives (inline <=3, collapsible >3),
 *   and optional proof-term jump to the Agent's full reasoning.
 */
export type NornRequestMetadata = NornRequestCardMetadata;

export interface NornCardLiveCursor {
  readonly actorKind: "agent" | "user";
  readonly actorId: string;
  readonly color: string;
  readonly label: string;
  readonly verbText?: string;
  readonly live: boolean;
  readonly onClick?: (event: ReactMouseEvent<HTMLButtonElement>) => void;
}

export function nornRequestMetadata(metadata: Record<string, unknown> | undefined): NornRequestMetadata | null {
  return parseNornRequestCardMetadata(metadata);
}

/** An option the person completes before sending: `High(say why)` takes words of their own. */
export const takesWords = (option: string) => option.includes("(");

/**
 * What is asked, apart from the rest of what the program wrote: the first
 * paragraph is the question the card leads with, and what follows a blank
 * line (how to answer, what the answer is for) reads under it as text.
 */
export function nornRequestWords(text: string): { asked: string; more: string } {
  const [asked = "", ...more] = text.trim().split(/\n[ \t]*\n/u);
  return { asked: asked.trim(), more: more.join("\n\n").trim() };
}

function resolveCardOptions(request: NornRequestMetadata): NornRequestOption[] {
  if (request.richOptions?.length) return request.richOptions;
  if (request.verb === "confirm") {
    return [{ value: "Yes", label: "Yes" }, { value: "No", label: "No" }];
  }
  if (request.verb === "choose" && request.options.length > 0) {
    return request.options.map((value) => ({
      value,
      label: value,
      ...(takesWords(value) ? { takesWords: true } : {}),
    }));
  }
  return [];
}

function inferLegacyResolution(
  outcome: string | undefined,
  request: NornRequestMetadata,
  options: readonly NornRequestOption[],
): NornRequestResolution | undefined {
  if (!outcome) return undefined;
  const answeredMatch = /^(.+?)\s+answered:\s*([\s\S]+)$/u.exec(outcome);
  if (answeredMatch) {
    const actorLabel = answeredMatch[1]!.trim();
    const answerText = answeredMatch[2]!.trim();
    const selectedValues = inferSelectedValuesFromAnswer(answerText, options, request.selectionMode ?? "single");
    return {
      status: "answered",
      actorKind: request.holderKind,
      actorLabel,
      ...(selectedValues.length ? { selectedValues } : {}),
      text: answerText,
      ...(request.delegatedBy ? { delegatedBy: request.delegatedBy } : {}),
    };
  }
  const declinedMatch = /^(.+?)\s+declined:\s*([\s\S]+)$/u.exec(outcome);
  if (declinedMatch) {
    return {
      status: "refused",
      actorKind: request.holderKind,
      actorLabel: declinedMatch[1]!.trim(),
      text: declinedMatch[2]!.trim(),
    };
  }
  if (outcome.startsWith(NORN_DELEGATED_NOTE)) {
    return {
      status: "delegated",
      actorKind: "person",
      actorLabel: request.holder,
      text: outcome,
    };
  }
  if (outcome.startsWith("It closed without an answer")) {
    return {
      status: "no_reply",
      actorKind: "system",
      actorLabel: "System",
      ...(request.otherwise ? { otherwise: request.otherwise, selectedValues: [request.otherwise] } : {}),
      text: outcome,
    };
  }
  return undefined;
}

export function NornRequestCard({
  request,
  channelId,
  outcome,
  resolution,
  liveCursors,
  token,
  userId,
  render = (text) => text,
  onHandleInSidePanel,
  onJumpToMessage,
}: {
  request: NornRequestMetadata;
  /** Draws the program's words as the conversation draws a message's: a Page or Channel it names is a link. */
  render?: (text: string) => ReactNode;
  channelId: string;
  /** How the request ended, once the Hub has said so on its message. */
  outcome?: string;
  /** Structured resolution metadata (selected values + Human vs AI attribution). */
  resolution?: NornRequestResolution;
  /** Active/parked collaborative cursors anchored to this card block. */
  liveCursors?: readonly NornCardLiveCursor[];
  token?: string | null;
  userId: string;
  /** When set (e.g. inline web-page popover card), renders read-only with one button to answer in the side panel. */
  onHandleInSidePanel?: () => void;
  /** Optional jump handler for opening the Agent's proof-term reply message. */
  onJumpToMessage?: (messageId: string) => void;
}) {
  const fetch = useXMatrixQueryFetch(userId);
  const [words, setWords] = useState("");
  const [otherText, setOtherText] = useState("");
  const [sent, setSent] = useState<{ note: string; resolution: NornRequestResolution } | null>(null);
  const [multiSelected, setMultiSelected] = useState<string[]>([]);
  const [previewOpen, setPreviewOpen] = useState<string | null>(null);
  const [showUnselected, setShowUnselected] = useState(false);

  const reply = useMutation({
    mutationFn: async (asked: {
      url: string;
      body: unknown;
      note: string;
      resolution: NornRequestResolution;
      failure: Parameters<typeof userErrorMessage>[1];
    }) => ({
      refusal: await postNornRequest(fetch, token, asked.url, asked.body),
      note: asked.note,
      resolution: asked.resolution,
    }),
    onSuccess: (answered) => {
      if (!answered.refusal) setSent({ note: answered.note, resolution: answered.resolution });
    },
  });

  const busy = reply.isPending;
  const error = reply.error && reply.variables
    ? userErrorMessage(reply.error, reply.variables.failure)
    : reply.data?.refusal || null;

  const options = resolveCardOptions(request);
  const isAgentHolder = request.holderKind === "agent";
  const isHolder = !isAgentHolder && request.holderUserId === userId;
  const effectiveResolution = resolution ?? sent?.resolution ?? inferLegacyResolution(outcome, request, options);
  const settledLabel = outcome ?? sent?.note;
  const isSettled = Boolean(settledLabel || effectiveResolution);
  const open = isHolder && !isSettled;
  const isMultiple = request.selectionMode === "multiple";
  const allowOther = request.allowOther === true;
  const hasRichDetails = options.some((opt) => Boolean(opt.description || opt.preview || opt.recommended) || opt.label !== opt.value)
    || isMultiple
    || allowOther;

  const [picked, setPicked] = useState<string | null>(null);
  const writing = options.length === 0 || picked !== null;
  const field = useRef<HTMLTextAreaElement>(null);
  const { asked, more } = nornRequestWords(request.text);

  const pickWordsOption = (option: NornRequestOption) => {
    setPicked(option.value);
    setWords(option.value);
    requestAnimationFrame(() => field.current?.focus());
  };

  const [delegating, setDelegating] = useState(false);
  const [to, setTo] = useState("");
  const [why, setWhy] = useState("");

  function send(result: "answered" | "refused", text: string, selectedValues?: string[]) {
    const note = result === "answered"
      ? `You answered: ${text}`
      : request.delegatedBy
        ? `You gave it back to ${request.delegatedBy.replace(/^@/u, "")}: ${text}`
        : `You declined: ${text}`;
    const optimisticResolution: NornRequestResolution = result === "answered"
      ? {
          status: "answered",
          actorKind: "person",
          actorLabel: request.holder.replace(/^@/u, "") || "You",
          actorId: userId,
          ...(selectedValues?.length ? { selectedValues } : {}),
          text,
          ...(request.delegatedBy ? { delegatedBy: request.delegatedBy } : {}),
        }
      : {
          status: request.delegatedBy ? "given_back" : "refused",
          actorKind: "person",
          actorLabel: request.holder.replace(/^@/u, "") || "You",
          actorId: userId,
          text,
          ...(request.delegatedBy ? { delegatedBy: request.delegatedBy } : {}),
        };
    reply.mutate({
      url: WEB_PROXY_ROUTES.channel_norn_request_answer(channelId, request.ref),
      body: { outcome: result, text },
      note,
      resolution: optimisticResolution,
      failure: "Couldn't send your answer",
    });
  }

  function submitMulti() {
    const selectedLabels = options
      .filter((opt) => multiSelected.includes(opt.value))
      .map((opt) => opt.value);
    const custom = otherText.trim();
    const parts = custom ? [...selectedLabels, custom] : selectedLabels;
    if (parts.length === 0) return;
    send("answered", parts.join(", "), selectedLabels);
  }

  function delegate() {
    const who = to.trim().startsWith("@") ? to.trim() : `@${to.trim()}`;
    const note = `${NORN_DELEGATED_NOTE}${who.slice(1)}${why.trim() ? `: ${why.trim()}` : ""}`;
    reply.mutate({
      url: WEB_PROXY_ROUTES.channel_norn_request_delegate(channelId, request.ref),
      body: { to: who, ...(why.trim() ? { reason: why.trim() } : {}) },
      note,
      resolution: {
        status: "delegated",
        actorKind: "person",
        actorLabel: request.holder.replace(/^@/u, "") || "You",
        actorId: userId,
        delegatedTo: who,
        ...(why.trim() ? { text: why.trim() } : {}),
      },
      failure: "Couldn't delegate the request",
    });
  }

  const toggleMulti = (value: string) => {
    setMultiSelected((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value]);
  };

  const decline = (
    <span className="flex items-center gap-1">
      {!request.delegatedBy && (
        <button
          type="button"
          disabled={busy}
          aria-expanded={delegating}
          onClick={() => setDelegating((shown) => !shown)}
          className={actionClass({ variant: "quiet", size: "sm" })}
        >
          <Forward className="size-3.5" />
          Delegate…
        </button>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => void send("refused", words.trim() || (request.delegatedBy ? "Given back" : "Declined"))}
        className={actionClass({ variant: "quiet", size: "sm" })}
      >
        <X className="size-3.5" />
        {request.delegatedBy ? "Give back" : "Decline"}
      </button>
    </span>
  );

  const delegatedAway = isHolder && settledLabel?.startsWith(NORN_DELEGATED_NOTE) === true;

  // Determine tri-state visual treatment (`open` | `evaluating` | `settled`) & live AI cursors.
  const activeCursors = !isSettled && liveCursors?.length
    ? liveCursors.filter((cursor) => cursor.live)
    : [];
  const primaryActiveCursor = activeCursors[0];
  const visualState: AskCardVisualState = isSettled
    ? "settled"
    : isAgentHolder
      ? "evaluating"
      : open
        ? "open"
        : "settled";

  const liveCursorSlot = !isSettled && activeCursors.length > 0 ? (
    <div className="flex flex-wrap items-center justify-end gap-1.5" data-testid="norn-card-live-cursors">
      {activeCursors.map((cursor) => (
        <button
          key={`${cursor.actorKind}:${cursor.actorId}`}
          type="button"
          onClick={cursor.onClick}
          className="inline-flex max-w-[220px] items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold text-white shadow-none transition-opacity hover:opacity-90"
          style={{ backgroundColor: cursor.color }}
          title={cursor.verbText ? `${cursor.label} · ${cursor.verbText}` : cursor.label}
        >
          <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-white/90" aria-hidden="true" />
          <span className="truncate">{cursor.label}</span>
          {cursor.verbText ? <span className="truncate font-medium text-white/85">· {cursor.verbText}</span> : null}
        </button>
      ))}
    </div>
  ) : null;

  // Settled option comparison state.
  const settledSelectedValues = effectiveResolution?.selectedValues?.length
    ? effectiveResolution.selectedValues
    : effectiveResolution?.status === "answered" && effectiveResolution.text
      ? inferSelectedValuesFromAnswer(effectiveResolution.text, options, request.selectionMode ?? "single")
      : effectiveResolution?.status === "no_reply" && effectiveResolution.otherwise
        ? [effectiveResolution.otherwise]
        : [];
  const selectedOptionSet = new Set(settledSelectedValues);
  const matchedSettledOptions = options.filter((opt) => selectedOptionSet.has(opt.value) || selectedOptionSet.has(opt.label));
  const unselectedSettledOptions = options.filter((opt) => !selectedOptionSet.has(opt.value) && !selectedOptionSet.has(opt.label));
  const showSettledComparison = isSettled
    && options.length > 0
    && (effectiveResolution?.status === "answered" || (effectiveResolution?.status === "no_reply" && Boolean(effectiveResolution.otherwise)));
  const collapseUnselected = unselectedSettledOptions.length > 0 && options.length > 3;

  const actorDisplayLabel = effectiveResolution?.actorLabel.replace(/^@/u, "") ?? request.holder.replace(/^@/u, "");
  const isAiResolved = effectiveResolution?.actorKind === "agent";
  const isTimeoutDefault = effectiveResolution?.status === "no_reply" && Boolean(effectiveResolution.otherwise);

  const canSubmitMulti = multiSelected.length > 0 || otherText.trim().length > 0;

  return (
    <AskCard
      who={request.asker ?? "A program"}
      kind={request.about ?? undefined}
      header={request.header ?? undefined}
      icon={isAgentHolder ? <Bot className="size-3.5" /> : <MessageCircleQuestion className="size-3.5" />}
      open={open}
      visualState={visualState}
      accentColor={primaryActiveCursor?.color}
      liveStatus={liveCursorSlot}
      aside={open && !onHandleInSidePanel && decline}
      question={<div className="app-ask-question [&_:is(p,li)]:m-0 [&_:is(p,li)]:[font:inherit] [&_:is(p,li)]:[letter-spacing:inherit]">{render(asked)}</div>}
      detail={<>
        {request.delegatedBy && <div>{request.delegatedBy.replace(/^@/u, "")} delegated this to you: you answer it for them.</div>}
        {more && <div className="app-ask-more mt-1.5 text-[var(--app-panel-ink,var(--foreground))] text-[14px] leading-[1.5] [overflow-wrap:anywhere]">{render(more)}</div>}
        {request.context && <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">{request.context}</div>}
        {request.by && !isSettled && <div>Closes {new Date(request.by).toLocaleString()}. {request.otherwise
          ? `Without an answer by then: ${request.otherwise}.` : "Without an answer by then it counts as no reply."}</div>}
      </>}
      status={settledLabel
        ? { tone: "settled", label: settledLabel }
        : isAgentHolder
          ? { tone: "secondary", label: primaryActiveCursor ? `${request.holder} evaluating` : `Waiting for ${request.holder}` }
          : !isHolder
            ? { tone: "secondary", label: `Waiting for ${request.holder}` }
            : options.length === 0 && { tone: "attention", label: "Waiting for your answer" }}
    >
      <AskError error={error} loadError={null} action="Couldn't send your answer" onRetry={() => reply.reset()} />

      {onHandleInSidePanel ? (
        (open || delegatedAway) ? (
          <div className="mt-3">
            <HandleInSidePanelButton onClick={onHandleInSidePanel} />
          </div>
        ) : null
      ) : (
        <>
          {delegatedAway && (
            <TakeBack
              requestRef={request.ref}
              onTakeBack={() => postNornRequest(fetch, token, WEB_PROXY_ROUTES.channel_norn_request_reclaim(channelId, request.ref), {})}
            />
          )}

          {open && delegating && (
            <form
              className="mt-3 flex flex-wrap items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (to.trim()) void delegate();
              }}
            >
              <input
                value={to}
                disabled={busy}
                onChange={(event) => setTo(event.target.value)}
                placeholder="@claude:2, @codex, or a person here"
                aria-label="Who answers it for you"
                autoComplete="off"
                className="h-7 min-w-36 flex-1 rounded-md border border-border bg-transparent px-2 text-sm text-foreground placeholder:text-muted-foreground"
              />
              <input
                value={why}
                disabled={busy}
                onChange={(event) => setWhy(event.target.value)}
                placeholder="Why (optional)"
                aria-label="Why it is theirs to answer"
                autoComplete="off"
                className="h-7 min-w-40 flex-[2] rounded-md border border-border bg-transparent px-2 text-sm text-foreground placeholder:text-muted-foreground"
              />
              <button type="submit" disabled={busy || !to.trim()} className={actionClass({ variant: "primary", size: "sm" })}>
                {busy ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <Forward className="size-3.5" />}
                Delegate
              </button>
            </form>
          )}

          {/* Open Human controls */}
          {open && !delegating && (
            <div className="mt-3 flex flex-col gap-2">
              {options.length > 0 && !hasRichDetails && (
                <div className="flex flex-wrap items-center gap-2">
                  {options.map((option, index) => (
                    <button
                      key={option.value}
                      type="button"
                      disabled={busy}
                      aria-pressed={option.takesWords ? picked === option.value : undefined}
                      onClick={() => (option.takesWords ? pickWordsOption(option) : void send("answered", option.value, [option.value]))}
                      className={actionClass({ variant: index === 0 || picked === option.value ? "primary" : "secondary", size: "sm" })}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )}

              {options.length > 0 && hasRichDetails && (
                <div className="flex flex-col gap-1.5" role={isMultiple ? "group" : "radiogroup"} aria-label={asked}>
                  {options.map((option) => {
                    const isChecked = isMultiple
                      ? multiSelected.includes(option.value)
                      : picked === option.value;
                    const Mark = isMultiple
                      ? (isChecked ? SquareCheck : Square)
                      : (isChecked ? CircleDot : Circle);
                    const isPreviewShown = previewOpen === option.value;
                    return (
                      <div key={option.value} className="app-redex-option-wrap">
                        <div className="flex min-w-0 items-stretch gap-1">
                          <button
                            type="button"
                            disabled={busy}
                            role={isMultiple ? "checkbox" : "radio"}
                            aria-checked={isChecked}
                            onClick={() => {
                              if (isMultiple) {
                                toggleMulti(option.value);
                              } else if (option.takesWords) {
                                pickWordsOption(option);
                              } else {
                                void send("answered", option.value, [option.value]);
                              }
                            }}
                            className={cn(
                              isChecked ? REDEX_OPTION_CHOSEN : REDEX_OPTION_BASE,
                              "flex min-w-0 flex-1 items-start gap-2.5 text-left transition-colors hover:bg-[var(--app-panel-paper,oklch(0.976_0.005_85))]",
                            )}
                          >
                            <Mark className="mt-[2px] size-4 shrink-0 text-[var(--app-ask-ink)]" aria-hidden="true" />
                            <span className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[14px] font-bold leading-snug text-foreground">{option.label}</span>
                                {option.recommended ? (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-[color-mix(in_oklch,var(--m-ink-attention,var(--accent))_14%,transparent)] px-1.5 py-[1px] text-[10.5px] font-bold text-[var(--m-ink-attention,var(--accent))]">
                                    <Sparkles className="size-2.5" aria-hidden="true" />
                                    推荐
                                  </span>
                                ) : null}
                              </span>
                              {option.description ? (
                                <span className="mt-0.5 block text-[12.5px] leading-snug text-muted-foreground">
                                  {option.description}
                                </span>
                              ) : null}
                            </span>
                          </button>
                          {option.preview ? (
                            <button
                              type="button"
                              disabled={busy}
                              aria-expanded={isPreviewShown}
                              onClick={() => setPreviewOpen(isPreviewShown ? null : option.value)}
                              className="shrink-0 self-start rounded px-2 py-1.5 text-[11.5px] font-semibold text-muted-foreground hover:text-foreground"
                              title="Toggle preview"
                            >
                              <Eye className="size-3.5" />
                            </button>
                          ) : null}
                        </div>
                        {option.preview && isPreviewShown ? (
                          <div className="mt-1 ml-6 rounded-md bg-foreground/[0.04] px-3 py-2 text-[12.5px] leading-relaxed ring-1 ring-inset ring-foreground/10">
                            {render(option.preview)}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}

                  {allowOther && (
                    <div className="app-ask-answer mt-0.5 flex min-w-0 items-start gap-2.5 rounded-[10px] bg-[var(--app-panel-paper,oklch(0.976_0.005_85))] py-2 pr-2 pl-3">
                      <Pencil className="mt-[3px] size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <input
                        type="text"
                        value={otherText}
                        disabled={busy}
                        onChange={(event) => setOtherText(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && !isMultiple && otherText.trim()) {
                            event.preventDefault();
                            void send("answered", otherText.trim());
                          } else if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && isMultiple && canSubmitMulti) {
                            event.preventDefault();
                            submitMulti();
                          }
                        }}
                        placeholder="其他，直接输入你的想法…"
                        aria-label="Other answer"
                        className="min-w-0 flex-1 bg-transparent text-[13.5px] text-foreground placeholder:text-muted-foreground focus:outline-none"
                      />
                      {!isMultiple && otherText.trim() ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void send("answered", otherText.trim())}
                          className={actionClass({ variant: "primary", size: "icon-sm" }, "rounded-full")}
                          aria-label="Send other answer"
                        >
                          {busy ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <ArrowUp className="size-4" />}
                        </button>
                      ) : null}
                    </div>
                  )}

                  {isMultiple && (
                    <div className="mt-1 flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy || !canSubmitMulti}
                        onClick={submitMulti}
                        className={actionClass({ variant: "primary", size: "sm" })}
                      >
                        {busy ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                        {multiSelected.length > 0 ? `确认选择 (${multiSelected.length})` : "确认提交"}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Quick suggestion chips for open `ask` questions */}
              {options.length === 0 && request.suggestions?.length ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {request.suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      disabled={busy}
                      onClick={() => void send("answered", suggestion)}
                      className="app-paper-tile px-2.5 py-1 text-[12.5px] font-semibold text-foreground"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              ) : null}

              {writing && (
                <div className="app-ask-answer rounded-[10px] bg-[var(--app-panel-paper,oklch(0.976_0.005_85))] py-2 pr-2 pl-3 cursor-text [&_button]:cursor-pointer [&_textarea::placeholder]:text-[var(--app-ask-ink)] [&_textarea::placeholder]:font-bold [&_textarea::placeholder]:opacity-100 flex min-w-0 items-start gap-3">
                  <span className="app-tool-state-icon mt-[3px]" data-state={words.trim() ? "running" : "attention"} aria-hidden="true">
                    <Pencil className="size-4" />
                  </span>
                  <textarea
                    ref={field}
                    value={words}
                    disabled={busy}
                    rows={1}
                    onChange={(event) => setWords(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && words.trim()) {
                        event.preventDefault();
                        void send("answered", words.trim());
                      }
                    }}
                    placeholder={picked ? "Complete the option you picked" : "Write your answer here…"}
                    aria-label="Your answer"
                    className="block max-h-60 min-h-0 min-w-0 flex-1 resize-none p-0 py-[3px] text-sm leading-relaxed field-sizing-content"
                  />
                  <button
                    type="button"
                    title="Send"
                    aria-label="Send"
                    disabled={busy || !words.trim()}
                    onClick={() => void send("answered", words.trim())}
                    className={actionClass({ variant: "primary", size: "icon-sm" }, "rounded-full")}
                  >
                    {busy ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <ArrowUp className="size-4" />}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Evaluating (Agent holds this request): show options being weighed read-only */}
          {!isSettled && isAgentHolder && options.length > 0 && (
            <ul className="mt-2.5 flex flex-col gap-1" data-testid="norn-agent-evaluating-options">
              {options.map((option) => (
                <StaticOptionRow key={option.value} option={option} multiple={isMultiple} muted={false} />
              ))}
            </ul>
          )}

          {/* Crystallized Normal Form (Settled state with explicit Human vs AI attribution) */}
          {showSettledComparison && (
            <div className="mt-2.5 flex flex-col gap-1.5" data-testid="norn-card-settled-state">
              <ul className="flex flex-col gap-1">
                {matchedSettledOptions.map((option) => (
                  <li
                    key={option.value}
                    data-redex-option="chosen"
                    className={cn(REDEX_OPTION_CHOSEN, "flex min-w-0 items-start gap-2.5")}
                  >
                    {isMultiple
                      ? <SquareCheck className="mt-[2px] size-4 shrink-0 text-foreground" aria-hidden="true" />
                      : <Check className="mt-[2px] size-4 shrink-0 text-foreground" aria-hidden="true" />}
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-[13.5px] font-bold text-foreground">{option.label}</span>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded px-1.5 py-[1px] text-[11px] font-semibold",
                            isAiResolved
                              ? "bg-[color-mix(in_oklch,var(--m-ink-attention,var(--accent))_13%,transparent)] text-[var(--m-ink-attention,var(--accent))]"
                              : "bg-foreground/[0.07] text-foreground",
                          )}
                          data-actor-kind={effectiveResolution?.actorKind ?? request.holderKind}
                        >
                          {isAiResolved
                            ? <Bot className="size-3" aria-hidden="true" />
                            : <User className="size-3" aria-hidden="true" />}
                          {isTimeoutDefault
                            ? "到期默认"
                            : isAiResolved
                              ? `${actorDisplayLabel} (AI)`
                              : actorDisplayLabel}
                          {effectiveResolution?.delegatedBy
                            ? ` · 受 ${effectiveResolution.delegatedBy.replace(/^@/u, "")} 委托`
                            : ""}
                        </span>
                      </span>
                      {option.description ? (
                        <span className="mt-0.5 block text-[12px] text-muted-foreground">{option.description}</span>
                      ) : null}
                    </span>
                  </li>
                ))}

                {/* Custom "Other" or non-matching answer text */}
                {matchedSettledOptions.length === 0 && effectiveResolution?.text ? (
                  <li
                    data-redex-option="chosen"
                    className={cn(REDEX_OPTION_CHOSEN, "flex min-w-0 items-start gap-2.5")}
                  >
                    <Check className="mt-[2px] size-4 shrink-0 text-foreground" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="text-[13.5px] font-bold text-foreground">{effectiveResolution.text}</span>
                    </span>
                  </li>
                ) : null}

                {/* Unselected options: inline when <= 3 total options, collapsible when > 3 */}
                {(!collapseUnselected || showUnselected) && unselectedSettledOptions.map((option) => (
                  <StaticOptionRow key={option.value} option={option} multiple={isMultiple} muted dataState="unselected" />
                ))}
              </ul>

              {(collapseUnselected || (isAiResolved && effectiveResolution?.answerMessageId && onJumpToMessage)) && (
                <div className="flex flex-wrap items-center gap-3 pt-0.5">
                  {collapseUnselected && (
                    <button
                      type="button"
                      onClick={() => setShowUnselected((shown) => !shown)}
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-muted-foreground hover:text-foreground"
                    >
                      {showUnselected ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                      {showUnselected ? "收起备选" : `其余 ${unselectedSettledOptions.length} 个备选`}
                    </button>
                  )}
                  {isAiResolved && effectiveResolution?.answerMessageId && onJumpToMessage && (
                    <button
                      type="button"
                      onClick={() => onJumpToMessage(effectiveResolution.answerMessageId!)}
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-muted-foreground hover:text-foreground"
                    >
                      查看 AI 依据
                      <ArrowUpRight className="size-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Settled freeform answer resolved by an Agent: keep concise normal form + proof-term link */}
          {isSettled && options.length === 0 && isAiResolved && effectiveResolution?.text && (
            <div className="mt-2.5 flex flex-col gap-1.5" data-testid="norn-card-settled-state">
              <div className={cn(REDEX_OPTION_CHOSEN, "flex min-w-0 items-start gap-2.5")}>
                <Bot className="mt-[2px] size-4 shrink-0 text-foreground" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded bg-[color-mix(in_oklch,var(--m-ink-attention,var(--accent))_13%,transparent)] px-1.5 py-[1px] text-[11px] font-semibold text-[var(--m-ink-attention,var(--accent))]" data-actor-kind="agent">
                      {actorDisplayLabel} (AI)
                    </span>
                  </div>
                  <div className="mt-1 line-clamp-3 text-[13.5px] leading-snug text-foreground">
                    {effectiveResolution.text}
                  </div>
                </div>
              </div>
              {effectiveResolution.answerMessageId && onJumpToMessage && (
                <button
                  type="button"
                  onClick={() => onJumpToMessage(effectiveResolution.answerMessageId!)}
                  className="inline-flex w-fit items-center gap-1 text-[12px] font-semibold text-muted-foreground hover:text-foreground"
                >
                  查看 AI 依据
                  <ArrowUpRight className="size-3.5" />
                </button>
              )}
            </div>
          )}
        </>
      )}
    </AskCard>
  );
}

const REDEX_OPTION_BASE = "rounded-[8px] px-[11px] py-[9px] bg-[color-mix(in_oklch,var(--app-panel-paper,oklch(0.976_0.005_85))_72%,transparent)]";
const REDEX_OPTION_CHOSEN = "rounded-[8px] px-[11px] py-[9px] bg-[var(--app-panel-paper,oklch(0.976_0.005_85))] ring-1 ring-inset ring-foreground/15";

function StaticOptionRow({ option, multiple, muted, dataState }: {
  option: NornRequestOption;
  multiple: boolean;
  muted: boolean;
  dataState?: string;
}) {
  return (
    <li
      {...(dataState ? { "data-redex-option": dataState } : {})}
      className={cn(REDEX_OPTION_BASE, "flex min-w-0 items-start gap-2.5", muted ? "opacity-45" : "opacity-80")}
    >
      {multiple
        ? <Square className="mt-[2px] size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        : <Circle className="mt-[2px] size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
      <span className="min-w-0 flex-1">
        <span className={cn(muted ? "text-[13px] font-medium" : "text-[13.5px] font-semibold", "text-foreground")}>
          {option.label}
        </span>
        {option.description ? (
          <span className="mt-0.5 block text-[12px] text-muted-foreground">{option.description}</span>
        ) : null}
      </span>
    </li>
  );
}

/** Posts to one of a request's routes; the Hub's refusal, if it gave one. */
export async function postNornRequest(fetch: typeof globalThis.fetch, token: string | null | undefined, url: string, body: unknown): Promise<string | undefined> {
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw await errorFromResponse(response);
  return (await response.json() as { refusal?: string }).refusal;
}

/**
 * Taking a delegated request back, offered while the Hub says the reader
 * delegated it and it is still open. It comes to them again as a new card.
 */
function TakeBack({ requestRef, onTakeBack }: { requestRef: string; onTakeBack: () => Promise<string | undefined> }) {
  const { found } = useNornRequest(requestRef);
  const [state, setState] = useState<{ busy?: boolean; done?: boolean; error?: string }>({});
  if (state.done) return <div className="mt-2 text-[13px] text-muted-foreground">You took it back: it comes to you again here.</div>;
  if (!found?.yoursToTakeBack) return null;
  return (
    <div className="mt-2 flex items-center gap-2">
      <button
        type="button"
        disabled={state.busy}
        onClick={() => {
          setState({ busy: true });
          void onTakeBack().then((refusal) => setState(refusal ? { error: refusal } : { done: true }),
            (takeBackError: unknown) => setState({ error: userErrorMessage(takeBackError, "Couldn't take the request back") ?? "Couldn't take the request back" }));
        }}
        className={actionClass({ variant: "secondary", size: "sm" })}
      >
        {state.busy ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <Undo2 className="size-3.5" />}
        Take back
      </button>
      {state.error && <span className="text-[13px] text-destructive">{state.error}</span>}
    </div>
  );
}
