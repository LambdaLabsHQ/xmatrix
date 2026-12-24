"use client";

import { useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  inferSelectedValuesFromAnswer, NORN_DELEGATED_NOTE, WEB_PROXY_ROUTES,
  type FaceOf, type NornRequestFormQuestion, type NornRequestOption, type NornRequestResolution,
} from "@xmatrix/protocol";
import { ArrowUp, Check, ChevronRight, Eye, Forward, Loader2, Pencil, Undo2 } from "lucide-react";

import { actionClass } from "@/components/ui/action-tone";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { statusChipClass } from "@/components/ui/status-tone";
import { isEnterSubmitKeyDown } from "@/lib/ime-keydown";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { errorFromResponse } from "@/lib/query/api-client";
import { useXMatrixQueryFetch } from "@/lib/query/use-query-fetch";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import { AskCard, AskError, HandleInSidePanelButton, type AskCardVisualState } from "./ask-card";
import { InlineRowPreview } from "./inline-row-preview";
import { nornRequestMetadata, nornRequestWords, takesWords, type NornRequestMetadata } from "./norn-request-metadata";
import { useNornRequest } from "./page-reference-chip";
import {
  ActionButton, PAPER_OPTION_ACTIVE, PAPER_OPTION_CHOSEN, PAPER_OPTION_ROW,
  PaperOtherInput, QuestionProgressPills, QUIET_CARD_ACTION, useMultiQuestionAnswers,
} from "./request-card-primitives";

export { nornRequestMetadata, nornRequestWords, takesWords, type NornRequestMetadata };

const PAPER_OPTION_LIST = "flex flex-col gap-0.5";
const SETTLED_ACTION_CLASS =
  "cursor-pointer text-[12px] font-normal text-[var(--app-panel-ink-faint,var(--muted-foreground))] transition-colors hover:text-foreground";
const INLINE_CODE_CLASS =
  "[&_code]:rounded-[4px] [&_code]:bg-[color-mix(in_oklch,var(--foreground)_5.5%,transparent)] [&_code]:px-[0.35em] [&_code]:font-mono [&_code]:text-[0.86em]";

export interface NornCardLiveCursor {
  readonly actorKind: "agent" | "user";
  readonly actorId: string;
  readonly color: string;
  readonly label: string;
  readonly verbText?: string;
  readonly face?: FaceOf;
  readonly liveInstanceId?: string;
  readonly live: boolean;
  readonly onClick?: (event: ReactMouseEvent<HTMLButtonElement>) => void;
}

export interface NornCardSettledOutcome {
  readonly outcome: "answered" | "refused" | "delegated";
  readonly text: string;
  readonly delegatedTo?: string;
}

type NornPendingTarget =
  | { kind: "option"; values: readonly string[] }
  | { kind: "suggestion"; value: string }
  | { kind: "decline" | "other" | "words" | "form" | "delegate" | "revise" };

interface NornRequestCardProps {
  request: NornRequestMetadata;
  render?: (text: string) => ReactNode;
  channelId: string;
  outcome?: string;
  resolution?: NornRequestResolution;
  liveCursors?: readonly NornCardLiveCursor[];
  renderAttachedCursors?: (cursors: readonly NornCardLiveCursor[]) => ReactNode;
  token?: string | null;
  userId: string;
  collapseFreeformComposer?: boolean;
  hideDeadlineFootnote?: boolean;
  cardClassName?: string;
  cardVisualState?: AskCardVisualState;
  cardTopRight?: ReactNode;
  cardFooterLeft?: ReactNode;
  activityFooter?: ReactNode;
  cardDataTestId?: string;
  cardDataOpen?: boolean;
  onCardClick?: (event: ReactMouseEvent<HTMLElement>) => void;
  onHandleInSidePanel?: () => void;
  onJumpToMessage?: (messageId: string) => void;
  onSettled?: (settled: NornCardSettledOutcome) => void;
}

function settledAnswerPreviewText(text: string): string {
  const trimmed = text.trim();
  return nornRequestWords(trimmed).asked || trimmed;
}

function toggleInList(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function visualWidthCh(text: string): number {
  let width = 0;
  for (const ch of text) width += ch.charCodeAt(0) > 0x7f ? 2 : 1;
  return width;
}

function formatRequestDeadline(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function inlineOptionLabelColCh(options: readonly NornRequestOption[], multiple: boolean): number | null {
  if (multiple || options.length === 0 || !options.some((opt) => Boolean(opt.description))) return null;
  let maxCh = 0;
  for (const opt of options) {
    const width = visualWidthCh(opt.label) + (opt.recommended ? 5 : 0);
    if (width > 16) return null;
    if (width > maxCh) maxCh = width;
  }
  return Math.max(6, maxCh + 1);
}

function resolveCardOptions(request: NornRequestMetadata): NornRequestOption[] {
  if (request.richOptions?.length) return request.richOptions;
  if (request.verb === "confirm") return [{ value: "Yes", label: "Yes" }, { value: "No", label: "No" }];
  if (request.verb === "choose" && request.options.length > 0) {
    return request.options.map((value) => ({ value, label: value, ...(takesWords(value) ? { takesWords: true } : {}) }));
  }
  return [];
}

function inferLegacyResolution(
  outcome: string | undefined,
  request: NornRequestMetadata,
  options: readonly NornRequestOption[],
): NornRequestResolution | undefined {
  if (!outcome) return undefined;
  const answered = /^(.+?)\s+answered:\s*([\s\S]+)$/u.exec(outcome);
  if (answered) {
    const text = answered[2]!.trim();
    const selectedValues = inferSelectedValuesFromAnswer(text, options, request.selectionMode ?? "single");
    return {
      status: "answered",
      actorKind: request.holderKind,
      actorLabel: answered[1]!.trim(),
      text,
      ...(selectedValues.length ? { selectedValues } : {}),
      ...(request.delegatedBy ? { delegatedBy: request.delegatedBy } : {}),
    };
  }
  const declined = /^(.+?)\s+declined:\s*([\s\S]+)$/u.exec(outcome);
  if (declined) {
    return { status: "refused", actorKind: request.holderKind, actorLabel: declined[1]!.trim(), text: declined[2]!.trim() };
  }
  if (outcome.startsWith(NORN_DELEGATED_NOTE)) {
    return { status: "delegated", actorKind: "person", actorLabel: request.holder, text: outcome };
  }
  if (outcome.startsWith("It closed without an answer")) {
    return {
      status: "no_reply",
      actorKind: "system",
      actorLabel: "System",
      text: outcome,
      ...(request.otherwise ? { otherwise: request.otherwise, selectedValues: [request.otherwise] } : {}),
    };
  }
  return undefined;
}

export function NornRequestCard({
  request, channelId, outcome, resolution, liveCursors, renderAttachedCursors, token, userId,
  render = (text) => text, collapseFreeformComposer = false, hideDeadlineFootnote = false,
  cardClassName, cardVisualState, cardTopRight, cardFooterLeft, activityFooter, cardDataTestId, cardDataOpen,
  onCardClick, onHandleInSidePanel, onJumpToMessage, onSettled,
}: NornRequestCardProps) {
  const fetch = useXMatrixQueryFetch(userId);
  const [sent, setSent] = useState<{ note: string; resolution: NornRequestResolution } | null>(null);
  const [answer, setAnswer] = useState({
    words: "",
    other: "",
    multi: [] as string[],
    picked: null as string | null,
    composerOpen: false,
  });
  const [delegateDraft, setDelegateDraft] = useState({ open: false, to: "", why: "" });
  const readerLocale = useReaderLocale();
  const zh = readerLocale === "zh";
  const [revise, setRevise] = useState({ open: false, selected: [] as string[], text: "", reason: "" });
  const [showUnselected, setShowUnselected] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);

  const reply = useMutation({
    mutationFn: async (asked: {
      url: string;
      body: unknown;
      note: string;
      resolution: NornRequestResolution;
      settled: NornCardSettledOutcome;
      failure: Parameters<typeof userErrorMessage>[1];
      pendingTarget?: NornPendingTarget;
    }) => ({
      refusal: await postNornRequest(fetch, token, asked.url, asked.body),
      note: asked.note,
      resolution: asked.resolution,
      settled: asked.settled,
    }),
    onSuccess: (answered) => {
      if (!answered.refusal) {
        setSent({ note: answered.note, resolution: answered.resolution });
        setRevise((cur) => ({ ...cur, open: false, reason: "" }));
        onSettled?.(answered.settled);
      }
    },
  });

  const busy = reply.isPending;
  const pendingTarget = busy ? (reply.variables?.pendingTarget ?? null) : null;
  const error = reply.error && reply.variables
    ? userErrorMessage(reply.error, reply.variables.failure)
    : reply.data?.refusal || null;

  const formQuestions = request.questions && request.questions.length > 1 ? request.questions : [];
  const isMultiQuestionForm = formQuestions.length > 1;
  const options = isMultiQuestionForm ? [] : resolveCardOptions(request);
  const isAgentHolder = request.holderKind === "agent";
  const isHolder = !isAgentHolder && request.holderUserId === userId;
  const effectiveResolution = sent?.resolution ?? resolution ?? inferLegacyResolution(outcome, request, options);
  const settledLabel = sent?.note ?? outcome;
  const isSettled = Boolean(settledLabel || effectiveResolution);
  const open = isHolder && !isSettled;
  const isMultiple = request.selectionMode === "multiple";
  const allowOther = request.allowOther === true;
  const hasRichDetails = isMultiple || allowOther
    || options.some((opt) => Boolean(opt.description || opt.preview || opt.recommended) || opt.label !== opt.value);
  const writing = !isMultiQuestionForm && (options.length === 0 || answer.picked !== null);
  const { asked, more } = nornRequestWords(request.text);
  const holderName = request.holder.replace(/^@/u, "") || "You";

  function personResolution(
    status: NornRequestResolution["status"],
    extra: Partial<NornRequestResolution>,
  ): NornRequestResolution {
    return { status, actorKind: "person", actorLabel: holderName, actorId: userId, ...extra };
  }

  function pickWordsOption(option: NornRequestOption) {
    setAnswer((cur) => ({ ...cur, picked: option.value, words: option.value }));
    requestAnimationFrame(() => field.current?.focus());
  }

  function send(
    result: "answered" | "refused",
    text: string,
    selectedValues?: string[],
    answers?: Record<string, string[]>,
    target?: NornPendingTarget,
  ) {
    const delegatedByClean = request.delegatedBy?.replace(/^@/u, "");
    const note = result === "answered"
      ? `You answered: ${text}`
      : delegatedByClean ? `You gave it back to ${delegatedByClean}: ${text}` : `You declined: ${text}`;
    reply.mutate({
      url: WEB_PROXY_ROUTES.channel_norn_request_answer(channelId, request.ref),
      body: { outcome: result, text, ...(answers ? { answers } : {}) },
      note,
      resolution: personResolution(
        result === "answered" ? "answered" : request.delegatedBy ? "given_back" : "refused",
        {
          text,
          ...(result === "answered" && selectedValues?.length ? { selectedValues } : {}),
          ...(result === "answered" && answers ? { formAnswers: answers } : {}),
          ...(request.delegatedBy ? { delegatedBy: request.delegatedBy } : {}),
        },
      ),
      settled: { outcome: result, text },
      failure: "Couldn't send your answer",
      ...(target ? { pendingTarget: target } : {}),
    });
  }

  function submitRevision(text: string, selectedValues?: string[], answers?: Record<string, string[]>) {
    const trimmed = text.trim();
    if (!trimmed) return;
    const reason = revise.reason.trim();
    const previousText = effectiveResolution?.text;
    reply.mutate({
      url: WEB_PROXY_ROUTES.channel_norn_request_reopen(channelId, request.ref),
      body: {
        answer: trimmed,
        ...(selectedValues?.length ? { selectedValues } : {}),
        ...(answers ? { answers } : {}),
        ...(reason ? { reason } : {}),
      },
      note: `${holderName} answered: ${trimmed}`,
      resolution: personResolution("answered", {
        text: trimmed,
        revised: true,
        ...(selectedValues?.length ? { selectedValues } : {}),
        ...(answers ? { formAnswers: answers } : {}),
        ...(previousText && previousText !== trimmed ? { previousText } : {}),
      }),
      settled: { outcome: "answered", text: trimmed },
      failure: "Couldn't send your answer",
      pendingTarget: { kind: "revise" },
    });
  }

  function submitMulti() {
    const selectedLabels = options.filter((opt) => answer.multi.includes(opt.value)).map((opt) => opt.value);
    const custom = answer.other.trim();
    const parts = custom ? [...selectedLabels, custom] : selectedLabels;
    if (parts.length > 0) {
      send("answered", parts.join(", "), selectedLabels, undefined, { kind: "option", values: selectedLabels });
    }
  }

  function delegate() {
    const who = delegateDraft.to.trim().startsWith("@") ? delegateDraft.to.trim() : `@${delegateDraft.to.trim()}`;
    const reason = delegateDraft.why.trim();
    reply.mutate({
      url: WEB_PROXY_ROUTES.channel_norn_request_delegate(channelId, request.ref),
      body: { to: who, ...(reason ? { reason } : {}) },
      note: `${NORN_DELEGATED_NOTE}${who.slice(1)}${reason ? `: ${reason}` : ""}`,
      resolution: personResolution("delegated", { delegatedTo: who, ...(reason ? { text: reason } : {}) }),
      settled: { outcome: "delegated", text: reason || who, delegatedTo: who },
      failure: "Couldn't delegate the request",
      pendingTarget: { kind: "delegate" },
    });
  }

  const isDeclinePending = pendingTarget?.kind === "decline";
  const decline = (
    <span className="flex items-center gap-2.5">
      {!request.delegatedBy && (
        <button type="button" disabled={busy} aria-expanded={delegateDraft.open}
          onClick={() => setDelegateDraft((cur) => ({ ...cur, open: !cur.open }))} className={QUIET_CARD_ACTION}>
          Delegate…
        </button>
      )}
      <button type="button" disabled={busy} className={QUIET_CARD_ACTION}
        onClick={() => void send("refused", answer.words.trim() || (request.delegatedBy ? "Given back" : "Declined"), undefined, undefined, { kind: "decline" })}>
        {isDeclinePending ? <AnimatedIcon icon={Loader2} className="size-3 animate-spin" /> : null}
        {isDeclinePending ? (request.delegatedBy ? "Giving back…" : "Declining…") : (request.delegatedBy ? "Give back" : "Decline")}
      </button>
    </span>
  );

  const delegatedAway = isHolder && settledLabel?.startsWith(NORN_DELEGATED_NOTE) === true;
  const activeCursors = !isSettled && liveCursors?.length ? liveCursors.filter((cursor) => cursor.live) : [];
  const primaryActiveCursor = activeCursors[0];
  const visualState: AskCardVisualState = isSettled ? "settled" : cardVisualState ?? (isAgentHolder ? "evaluating" : open ? "open" : "settled");
  const attachedCursorsNode = liveCursors?.length
    ? renderAttachedCursors
      ? renderAttachedCursors(liveCursors)
      : activeCursors.length > 0 ? <LiveCursorPills cursors={activeCursors} /> : null
    : null;

  const settledSelectedValues = effectiveResolution?.selectedValues?.length
    ? effectiveResolution.selectedValues
    : effectiveResolution?.status === "answered" && effectiveResolution.text
      ? inferSelectedValuesFromAnswer(effectiveResolution.text, options, request.selectionMode ?? "single")
      : effectiveResolution?.status === "no_reply" && effectiveResolution.otherwise ? [effectiveResolution.otherwise] : [];
  const selectedSet = new Set(settledSelectedValues);
  const matchedSettled = options.filter((opt) => selectedSet.has(opt.value) || selectedSet.has(opt.label));
  const unselectedSettled = options.filter((opt) => !selectedSet.has(opt.value) && !selectedSet.has(opt.label));
  const showSettledComparison = isSettled && options.length > 0
    && (effectiveResolution?.status === "answered" || (effectiveResolution?.status === "no_reply" && Boolean(effectiveResolution.otherwise)));
  const collapseUnselected = unselectedSettled.length > 0 && options.length > 3;

  const isAiResolved = effectiveResolution?.actorKind === "agent";
  const canRevise = isSettled && !onHandleInSidePanel && Boolean(request.asker) && effectiveResolution?.status === "answered";
  const showSettledMultiForm = isSettled && !revise.open && isMultiQuestionForm && effectiveResolution?.status === "answered";
  const showSettledFreeform = isSettled && !revise.open && !isMultiQuestionForm && options.length === 0
    && Boolean(effectiveResolution?.text) && (isAiResolved || canRevise || Boolean(effectiveResolution?.revised));

  const statusChipLabel = settledLabel
    ? (showSettledFreeform || showSettledMultiForm) && effectiveResolution?.status === "answered"
      ? (settledLabel.startsWith("You answered") ? "You answered" : `${effectiveResolution.actorLabel} answered`)
      : settledLabel
    : undefined;

  const canSubmitMulti = answer.multi.length > 0 || answer.other.trim().length > 0;
  const canSubmitRevision = !busy
    && (options.length > 0 ? (revise.selected.length > 0 || Boolean(revise.text.trim())) : Boolean(revise.text.trim()));

  function handleSubmitRevision() {
    if (!canSubmitRevision) return;
    const parts = [
      ...options.filter((opt) => revise.selected.includes(opt.value)).map((opt) => opt.value),
      ...(revise.text.trim() ? [revise.text.trim()] : []),
    ];
    submitRevision(parts.join(", "), revise.selected);
  }

  function beginRevision() {
    setRevise({
      open: true,
      selected: settledSelectedValues,
      text: options.length > 0 ? "" : (effectiveResolution?.text ?? ""),
      reason: "",
    });
  }

  const actorBadge = (
    <ResolutionActorBadge
      resolution={effectiveResolution}
      fallbackKind={request.holderKind}
      actorLabel={effectiveResolution?.actorLabel.replace(/^@/u, "") ?? request.holder.replace(/^@/u, "")}
      isTimeoutDefault={effectiveResolution?.status === "no_reply" && Boolean(effectiveResolution.otherwise)}
    />
  );

  const settledFooter = (withCollapse = false) => (
    <SettledFooter
      previousText={effectiveResolution?.previousText}
      currentText={effectiveResolution?.text}
      collapseUnselected={withCollapse && collapseUnselected}
      unselectedCount={withCollapse ? unselectedSettled.length : 0}
      showUnselected={showUnselected}
      onToggleUnselected={withCollapse ? () => setShowUnselected((shown) => !shown) : undefined}
      canRevise={canRevise}
      onRevise={beginRevision}
      proofMessageId={isAiResolved ? effectiveResolution?.answerMessageId : undefined}
      onJumpToMessage={onJumpToMessage}
    />
  );

  const inlineColCh = inlineOptionLabelColCh(options, isMultiple);
  const inlineColStyle: CSSProperties | undefined = inlineColCh ? ({ "--ask-opt-col": `${inlineColCh}ch` } as CSSProperties) : undefined;
  const deadlineFootnote = request.by && !isSettled
    ? hideDeadlineFootnote
      ? (request.otherwise ? `Without an answer by then: ${request.otherwise}.` : undefined)
      : `Closes ${formatRequestDeadline(request.by)}. ${request.otherwise ? `Without an answer by then: ${request.otherwise}.` : "Without an answer by then it counts as no reply."}`
    : undefined;
  const showCollapsedWriteTrigger = writing && collapseFreeformComposer && options.length === 0 && answer.picked === null && !answer.composerOpen;

  const isProgramTaskCard = !request.asker && isAgentHolder && !isMultiQuestionForm && options.length === 0 && !onHandleInSidePanel;
  const programTaskAccentStyle: CSSProperties | undefined = visualState === "evaluating"
    ? ({ "--app-ask-ink": primaryActiveCursor?.color ?? "var(--m-ink-attention, var(--accent))" } as CSSProperties)
    : undefined;

  const cardNode = isProgramTaskCard ? (
    <section
      className={cn(
        "app-paper-card app-ask-card mt-1.5 w-full min-w-0 transition-[background-color] duration-300 ease-out",
        cardClassName,
      )}
      data-ask-card={visualState}
      data-norn-program-task="true"
      data-testid={cardDataTestId}
      data-open={cardDataOpen || undefined}
      style={programTaskAccentStyle}
      onClick={onCardClick}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[12px] leading-[1.4]">
        {cardFooterLeft ?? (
          <span className="app-ask-card-kicker min-w-0 truncate font-medium">
            {request.header || (request.about ? `A program · ${request.about}` : "A program asks")}
          </span>
        )}
        <span aria-hidden="true" className="text-muted-foreground/45">·</span>
        <span className="inline-flex min-w-0 items-center gap-1.5">
          {isSettled && effectiveResolution?.status === "answered" ? (
            <Check className="size-3 shrink-0 text-[var(--m-ink-attention,var(--accent))]" strokeWidth={2.25} aria-hidden="true" />
          ) : null}
          {actorBadge}
        </span>
        {statusChipLabel ? (
          <span className={statusChipClass("settled", "ml-auto max-w-full min-w-0 shrink overflow-hidden")} title={statusChipLabel}>
            <span className="min-w-0 truncate">{statusChipLabel}</span>
          </span>
        ) : (
          <span className={statusChipClass("secondary", "ml-auto max-w-full min-w-0 shrink overflow-hidden")}>
            <span className="min-w-0 truncate">
              {primaryActiveCursor ? `${request.holder} evaluating` : `Waiting for ${request.holder}`}
            </span>
          </span>
        )}
        {cardTopRight ? <div className="flex shrink-0 items-center gap-1">{cardTopRight}</div> : null}
      </div>

      <ProgramTaskPrompt
        asked={asked}
        more={more}
        context={request.context ?? undefined}
        delegatedBy={request.delegatedBy ?? undefined}
        settled={isSettled}
        render={render}
      />

      {isSettled && effectiveResolution?.text ? (
        <div
          className="mt-2.5 border-t border-foreground/[0.07] pt-2.5"
          data-testid="norn-card-settled-state"
        >
          <ProgramTaskOutcomeBody text={effectiveResolution.text} render={render} />
          {settledFooter()}
        </div>
      ) : null}

      {deadlineFootnote ? (
        <div className="mt-2 text-[11.5px] leading-[1.45] text-[var(--app-panel-ink-faint,var(--muted-foreground))]">
          {deadlineFootnote}
        </div>
      ) : null}

      {activityFooter}
    </section>
  ) : (
    <AskCard
      who={request.asker ?? "A program"}
      kind={request.about ?? undefined}
      header={request.header ?? undefined}
      topRight={cardTopRight}
      footerLeft={cardFooterLeft}
      open={open}
      visualState={visualState}
      accentColor={primaryActiveCursor?.color}
      aside={open && !onHandleInSidePanel && decline}
      questionTone={request.verb === "run" || visualWidthCh(asked) > 140 ? "body" : "headline"}
      className={cardClassName}
      dataTestId={cardDataTestId}
      dataOpen={cardDataOpen}
      onClick={onCardClick}
      question={<div className="app-ask-question [&>.rich-message]:mt-0 [&>.rich-message]:text-[inherit] [&>.rich-message]:leading-[inherit] [&_:is(p,li)]:m-0 [&_:is(p,li)]:[font:inherit] [&_:is(p,li)]:[letter-spacing:inherit]">{render(asked)}</div>}
      detail={(request.delegatedBy || more || request.context) ? <>
        {request.delegatedBy && <div>{request.delegatedBy.replace(/^@/u, "")} delegated this to you: you answer it for them.</div>}
        {more && <div className="app-ask-more mt-1.5 text-[13.5px] leading-[1.55] text-foreground/85 [overflow-wrap:anywhere] [&>.rich-message]:mt-0 [&>.rich-message]:text-[inherit] [&>.rich-message]:leading-[inherit]">{render(more)}</div>}
        {request.context && <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">{request.context}</div>}
      </> : undefined}
      footnote={deadlineFootnote}
      status={statusChipLabel
        ? { tone: "settled", label: statusChipLabel }
        : isAgentHolder
          ? { tone: "secondary", label: primaryActiveCursor ? `${request.holder} evaluating` : `Waiting for ${request.holder}` }
          : !isHolder ? { tone: "secondary", label: `Waiting for ${request.holder}` }
          : busy ? { tone: "attention", label: pendingTarget?.kind === "delegate" ? "Delegating…" : "Saving…" }
          : options.length === 0 && !collapseFreeformComposer && { tone: "attention", label: "Waiting for your answer" }}
    >
      <AskError error={error} loadError={null} action="Couldn't send your answer" onRetry={() => reply.reset()} />

      {onHandleInSidePanel ? (
        (open || delegatedAway) ? <div className="mt-3"><HandleInSidePanelButton onClick={onHandleInSidePanel} /></div> : null
      ) : (
        <>
          {delegatedAway && (
            <TakeBack requestRef={request.ref}
              onTakeBack={() => postNornRequest(fetch, token, WEB_PROXY_ROUTES.channel_norn_request_reclaim(channelId, request.ref), {})} />
          )}

          {open && delegateDraft.open && (
            <form className="mt-3 flex flex-wrap items-center gap-2"
              onSubmit={(event) => { event.preventDefault(); if (delegateDraft.to.trim()) void delegate(); }}>
              <input value={delegateDraft.to} disabled={busy}
                onChange={(event) => setDelegateDraft((cur) => ({ ...cur, to: event.target.value }))}
                placeholder="@claude:2, @codex, or a person here" aria-label="Who answers it for you" autoComplete="off"
                className="h-7 min-w-36 flex-1 rounded-md border border-border bg-transparent px-2 text-sm text-foreground placeholder:text-muted-foreground" />
              <input value={delegateDraft.why} disabled={busy}
                onChange={(event) => setDelegateDraft((cur) => ({ ...cur, why: event.target.value }))}
                placeholder="Why (optional)" aria-label="Why it is theirs to answer" autoComplete="off"
                className="h-7 min-w-40 flex-[2] rounded-md border border-border bg-transparent px-2 text-sm text-foreground placeholder:text-muted-foreground" />
              <ActionButton type="submit" busy={busy} disabled={busy || !delegateDraft.to.trim()} icon={Forward}>
                Delegate
              </ActionButton>
            </form>
          )}

          {open && !delegateDraft.open && (
            <div className="mt-2.5 flex flex-col gap-2">
              {isMultiQuestionForm && (
                <MultiQuestionForm questions={formQuestions} busy={busy} render={render} submitLabel={zh ? "确认提交" : "Submit"}
                  onSubmit={(text, values, answers) => send("answered", text, values, answers, { kind: "form" })} />
              )}

              {!isMultiQuestionForm && options.length > 0 && !hasRichDetails && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5" aria-busy={busy || undefined}>
                  {options.map((option, index) => {
                    const pending = pendingTarget?.kind === "option" && pendingTarget.values.includes(option.value);
                    return (
                      <button
                        key={option.value}
                        type="button"
                        disabled={busy}
                        aria-pressed={option.takesWords ? answer.picked === option.value : pending || undefined}
                        data-redex-option-pending={pending ? "true" : undefined}
                        onClick={() => option.takesWords
                          ? pickWordsOption(option)
                          : void send("answered", option.value, [option.value], undefined, { kind: "option", values: [option.value] })}
                        className={actionClass(
                          { variant: pending || index === 0 || answer.picked === option.value ? "primary" : "secondary", size: "sm" },
                          cn("transition-opacity duration-150", busy && !pending && "opacity-50"),
                        )}
                      >
                        {pending ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : null}
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {!isMultiQuestionForm && options.length > 0 && hasRichDetails && (
                <div className="flex flex-col" aria-busy={busy || undefined}>
                  <OptionRowList
                    options={options}
                    multiple={isMultiple}
                    inlineColStyle={inlineColStyle}
                    inlineGrid={Boolean(inlineColCh)}
                    ariaLabel={asked}
                    busy={busy}
                    render={render}
                    isChecked={(option) => isMultiple
                      ? answer.multi.includes(option.value)
                      : (answer.picked === option.value || (pendingTarget?.kind === "option" && pendingTarget.values.includes(option.value)))}
                    isPending={(option) => pendingTarget?.kind === "option" && pendingTarget.values.includes(option.value)}
                    onSelect={(option) => {
                      if (isMultiple) setAnswer((cur) => ({ ...cur, multi: toggleInList(cur.multi, option.value) }));
                      else if (option.takesWords) pickWordsOption(option);
                      else void send("answered", option.value, [option.value], undefined, { kind: "option", values: [option.value] });
                    }}
                    footer={allowOther ? (
                      <PaperOtherInput
                        value={answer.other}
                        disabled={busy}
                        placeholder={zh ? "其他，直接输入你的想法…" : "Other, type your thoughts…"}
                        ariaLabel="Other answer"
                        wrapperClassName="cursor-text"
                        onChange={(other) => setAnswer((cur) => ({ ...cur, other }))}
                        onEnterSubmit={() => {
                          if (!isMultiple && answer.other.trim()) void send("answered", answer.other.trim(), undefined, undefined, { kind: "other" });
                          else if (isMultiple && canSubmitMulti) submitMulti();
                        }}
                        trailing={!isMultiple && answer.other.trim() ? (
                          <ActionButton size="icon-sm" busy={busy} disabled={busy} icon={ArrowUp} iconClassName="size-4"
                            ariaLabel="Send other answer" className="rounded-full"
                            onClick={() => void send("answered", answer.other.trim(), undefined, undefined, { kind: "other" })} />
                        ) : null}
                      />
                    ) : null}
                  />
                  {isMultiple && (
                    <div className="mt-2.5 flex items-center gap-2">
                      <ActionButton busy={busy} disabled={busy || !canSubmitMulti} icon={Check} onClick={submitMulti}>
                        {answer.multi.length > 0
                          ? (zh ? `确认选择 (${answer.multi.length})` : `Confirm (${answer.multi.length})`)
                          : (zh ? "确认提交" : "Submit")}
                      </ActionButton>
                    </div>
                  )}
                </div>
              )}

              {!isMultiQuestionForm && options.length === 0 && request.suggestions?.length ? (
                <div className="flex flex-wrap items-center gap-1.5" aria-busy={busy || undefined}>
                  {request.suggestions.map((suggestion) => {
                    const pending = pendingTarget?.kind === "suggestion" && pendingTarget.value === suggestion;
                    return (
                      <button
                        key={suggestion}
                        type="button"
                        disabled={busy}
                        data-redex-option-pending={pending ? "true" : undefined}
                        onClick={() => void send("answered", suggestion, undefined, undefined, { kind: "suggestion", value: suggestion })}
                        className={cn(
                          "app-paper-tile inline-flex cursor-pointer items-center gap-1.5 px-2.5 py-1 text-[12.5px] font-medium text-foreground transition-[background-color,opacity] duration-150 disabled:cursor-wait",
                          pending && "bg-[color-mix(in_oklch,var(--app-ask-ink)_12%,transparent)]",
                          busy && !pending && "opacity-50",
                        )}
                      >
                        {pending ? <AnimatedIcon icon={Loader2} className="size-3 animate-spin text-[var(--app-ask-ink)]" /> : null}
                        {suggestion}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {showCollapsedWriteTrigger ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <ActionButton disabled={busy} icon={Pencil} onClick={() => {
                    setAnswer((cur) => ({ ...cur, composerOpen: true }));
                    requestAnimationFrame(() => field.current?.focus());
                  }}>
                    Write…
                  </ActionButton>
                </div>
              ) : writing ? (
                <div
                  className="app-ask-answer rounded-[8px] bg-[var(--app-panel-paper,oklch(0.976_0.005_85))] py-2 pr-2 pl-3 cursor-text [&_button]:cursor-pointer [&_textarea::placeholder]:text-muted-foreground [&_textarea::placeholder]:font-normal [&_textarea::placeholder]:opacity-100 flex min-w-0 items-start gap-2.5"
                  onClick={(event) => {
                    if (event.target instanceof Element && event.target.closest("button, textarea")) return;
                    field.current?.focus();
                  }}
                >
                  <span className="app-tool-state-icon mt-[3px]" data-state={answer.words.trim() ? "running" : "attention"} aria-hidden="true">
                    <Pencil className="size-3.5" strokeWidth={1.75} />
                  </span>
                  <textarea
                    ref={field}
                    value={answer.words}
                    disabled={busy}
                    rows={1}
                    onChange={(event) => setAnswer((cur) => ({ ...cur, words: event.target.value }))}
                    onKeyDown={(event) => {
                      if (event.key === "Escape" && collapseFreeformComposer && !busy) {
                        event.preventDefault();
                        setAnswer((cur) => (cur.picked !== null ? { ...cur, picked: null, words: "" } : { ...cur, composerOpen: false }));
                        return;
                      }
                      if (!isEnterSubmitKeyDown(event)) return;
                      event.preventDefault();
                      if (!busy && answer.words.trim()) {
                        void send("answered", answer.words.trim(), undefined, undefined, { kind: "words" });
                      }
                    }}
                    placeholder={answer.picked ? "Complete the option you picked" : "Write your answer here…"}
                    aria-label="Your answer"
                    className="block max-h-60 min-h-0 min-w-0 flex-1 resize-none p-0 py-[3px] text-sm leading-relaxed field-sizing-content"
                  />
                  <ActionButton size="icon-sm" title="Send" ariaLabel="Send" busy={busy} disabled={busy || !answer.words.trim()}
                    icon={ArrowUp} iconClassName="size-4" className="rounded-full"
                    onClick={() => void send("answered", answer.words.trim(), undefined, undefined, { kind: "words" })} />
                </div>
              ) : null}
            </div>
          )}

          {!isSettled && isAgentHolder && (options.length > 0 || isMultiQuestionForm) && (
            <div className="mt-2.5 flex flex-col gap-2" data-testid="norn-agent-evaluating-options">
              {isMultiQuestionForm ? formQuestions.map((question, idx) => (
                <div key={question.id} className="flex flex-col gap-1">
                  <div className="text-[12.5px] font-semibold text-foreground/85">
                    {question.header ? `${question.header} · ` : `${idx + 1}. `}{question.label}
                  </div>
                  <ul className={PAPER_OPTION_LIST}>
                    {question.options.map((option) => (
                      <StaticOptionRow key={option.value} option={option} multiple={question.selectionMode === "multiple"} muted={false} />
                    ))}
                  </ul>
                </div>
              )) : (
                <ul className={PAPER_OPTION_LIST}>
                  {options.map((option) => <StaticOptionRow key={option.value} option={option} multiple={isMultiple} muted={false} />)}
                </ul>
              )}
            </div>
          )}

          {showSettledMultiForm && (
            <div className="mt-2.5 flex flex-col gap-2" data-testid="norn-card-settled-state">
              <div className={PAPER_OPTION_LIST}>
                {formQuestions.map((question, idx) => {
                  const chosen = effectiveResolution.formAnswers?.[question.id] ?? [];
                  return (
                    <div key={question.id} className="py-[3px]">
                      <div className={cn(PAPER_OPTION_CHOSEN, "-mx-2 flex min-w-0 flex-col gap-1")}>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11.5px] font-semibold text-muted-foreground">{question.header ?? `Q${idx + 1}`}</span>
                          <span className="text-[13px] font-semibold text-foreground">{question.label}</span>
                          {idx === 0 && actorBadge}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium text-foreground [overflow-wrap:anywhere]">
                          <Check className="size-3.5 shrink-0 text-foreground" strokeWidth={2.25} aria-hidden="true" />
                          <span className="min-w-0">{chosen.length > 0 ? chosen.join(", ") : (effectiveResolution.text ?? "")}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {settledFooter()}
            </div>
          )}

          {showSettledComparison && !revise.open && (
            <div className="mt-2.5 flex flex-col gap-1.5" data-testid="norn-card-settled-state">
              <ul className={PAPER_OPTION_LIST}>
                {matchedSettled.map((option) => (
                  <SettledChosenRow key={option.value} label={option.label} description={option.description} actorBadge={actorBadge} />
                ))}
                {matchedSettled.length === 0 && effectiveResolution?.text ? (
                  <SettledChosenRow
                    label={<span className="min-w-0 [overflow-wrap:anywhere] [&_:is(p,li)]:m-0 [&_:is(p,li)]:[font:inherit]">{render(effectiveResolution.text)}</span>}
                    actorBadge={actorBadge}
                  />
                ) : null}
                {(!collapseUnselected || showUnselected) && unselectedSettled.map((option) => (
                  <StaticOptionRow key={option.value} option={option} multiple={isMultiple} muted dataState="unselected" />
                ))}
              </ul>
              {settledFooter(true)}
            </div>
          )}

          {showSettledFreeform && effectiveResolution?.text && (
            <div className="mt-2 flex flex-col gap-1.5" data-testid="norn-card-settled-state">
              <div className={cn(PAPER_OPTION_CHOSEN, "-mx-2 flex min-w-0 items-start gap-2")}>
                <Check className="mt-[3px] size-3.5 shrink-0 text-foreground" strokeWidth={2.25} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">{actorBadge}</div>
                  <div className="mt-0.5 text-[14px] leading-[1.55] text-foreground [overflow-wrap:anywhere] [&>.rich-message]:mt-0 [&>.rich-message]:text-[inherit] [&>.rich-message]:leading-[inherit] [&_:is(p,li,h1,h2,h3,h4)]:m-0 [&_:is(p,li)]:[font:inherit] [&_:is(h1,h2,h3,h4)]:text-[inherit] [&_:is(h1,h2,h3,h4)]:font-semibold">
                    {render(settledAnswerPreviewText(effectiveResolution.text))}
                  </div>
                </div>
              </div>
              {settledFooter()}
            </div>
          )}

          {revise.open && (
            <div className="mt-2.5 flex flex-col gap-2" data-testid="norn-card-revise-panel">
              {isMultiQuestionForm ? (
                <MultiQuestionForm
                  questions={formQuestions}
                  initialSelections={effectiveResolution?.formAnswers}
                  busy={busy}
                  render={render}
                  submitLabel={zh ? "保存修订" : "Save revision"}
                  onCancel={() => setRevise((cur) => ({ ...cur, open: false }))}
                  onSubmit={(text, values, answers) => submitRevision(text, values, answers)}
                />
              ) : (
                <>
                  {options.length > 0 && (
                    <OptionRowList
                      options={options}
                      multiple={isMultiple}
                      inlineColStyle={inlineColStyle}
                      inlineGrid={Boolean(inlineColCh)}
                      ariaLabel={zh ? `修订：${asked}` : `Revise: ${asked}`}
                      busy={busy}
                      render={render}
                      isChecked={(option) => revise.selected.includes(option.value)}
                      onSelect={(option) => setRevise((cur) => ({
                        ...cur,
                        selected: isMultiple ? toggleInList(cur.selected, option.value) : [option.value],
                      }))}
                    />
                  )}
                  {(options.length === 0 || allowOther) && (
                    <textarea
                      value={revise.text}
                      disabled={busy}
                      rows={2}
                      onChange={(event) => setRevise((cur) => ({ ...cur, text: event.target.value }))}
                      onKeyDown={(event) => {
                        if (!isEnterSubmitKeyDown(event)) return;
                        event.preventDefault();
                        handleSubmitRevision();
                      }}
                      placeholder={options.length > 0
                        ? (zh ? "其他回答（可选）" : "Other answer (optional)")
                        : (zh ? "输入修订后的回答…" : "Type your revised answer…")}
                      aria-label="Revised answer"
                      className="rounded-[8px] bg-[var(--app-panel-paper,oklch(0.976_0.005_85))] px-3 py-2 text-[13.5px] text-foreground placeholder:text-muted-foreground focus:outline-none"
                    />
                  )}
                  <input
                    type="text"
                    value={revise.reason}
                    disabled={busy}
                    onChange={(event) => setRevise((cur) => ({ ...cur, reason: event.target.value }))}
                    onKeyDown={(event) => {
                      if (!isEnterSubmitKeyDown(event)) return;
                      event.preventDefault();
                      handleSubmitRevision();
                    }}
                    placeholder={zh ? "修订原因（可选，将同步通知提问的 Agent）" : "Reason for revision (optional; notifies the asking Agent)"}
                    aria-label="Revision reason"
                    className="h-8 rounded-md border border-border bg-transparent px-2.5 text-[13px] text-foreground placeholder:text-muted-foreground"
                  />
                  <div className="flex items-center gap-2">
                    <ActionButton busy={busy} disabled={!canSubmitRevision} icon={Check} onClick={handleSubmitRevision}>
                      {zh ? "保存修订" : "Save revision"}
                    </ActionButton>
                    <ActionButton variant="quiet" disabled={busy} onClick={() => setRevise((cur) => ({ ...cur, open: false }))}>
                      {zh ? "取消" : "Cancel"}
                    </ActionButton>
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}
      {activityFooter}
    </AskCard>
  );

  return attachedCursorsNode ? <>{cardNode}{attachedCursorsNode}</> : cardNode;
}

const PROGRAM_PROMPT_COMPACT_CLASS =
  "text-[12.5px] font-normal leading-[1.5] text-[var(--app-panel-ink-muted,var(--muted-foreground))] [overflow-wrap:anywhere] [&>.rich-message]:mt-0 [&>.rich-message]:text-[inherit] [&>.rich-message]:leading-[inherit] [&_:is(p,li)]:m-0 [&_:is(p,li)]:[font:inherit] [&_:is(p,li)]:[letter-spacing:inherit]";

function ProgramTaskPrompt({
  asked, more, context, delegatedBy, settled, render,
}: {
  asked: string;
  more?: string;
  context?: string;
  delegatedBy?: string;
  settled: boolean;
  render: (text: string) => ReactNode;
}) {
  const zh = useReaderLocale() === "zh";
  const hasExtra = Boolean(more || context || delegatedBy);
  const collapsible = hasExtra || visualWidthCh(asked) > 96;

  if (!collapsible) {
    return (
      <div className={cn("app-ask-question mt-1.5", PROGRAM_PROMPT_COMPACT_CLASS)} data-testid="norn-program-prompt">
        {render(asked)}
      </div>
    );
  }

  return (
    <details
      className="group/prompt mt-1.5"
      data-testid="norn-program-prompt"
      data-prompt-collapsible="true"
    >
      <summary
        className={cn(
          "flex cursor-pointer list-none items-start gap-1.5 transition-colors hover:text-foreground/85 [&::-webkit-details-marker]:hidden",
          PROGRAM_PROMPT_COMPACT_CLASS,
        )}
      >
        <ChevronRight
          aria-hidden="true"
          className="mt-[3px] size-3.5 shrink-0 opacity-65 transition-transform group-open/prompt:rotate-90"
        />
        <span className={cn("min-w-0 flex-1 group-open/prompt:hidden", settled ? "line-clamp-2" : "line-clamp-3")}>
          {render(asked)}
        </span>
        <span className="hidden text-[12px] font-medium text-foreground/75 group-open/prompt:inline">
          {zh ? "任务指令" : "Task prompt"}
        </span>
      </summary>
      <div className={cn("mt-1.5 space-y-1.5 pl-5", PROGRAM_PROMPT_COMPACT_CLASS)}>
        <div>{render(asked)}</div>
        {delegatedBy ? (
          <div>{delegatedBy.replace(/^@/u, "")} delegated this to you: you answer it for them.</div>
        ) : null}
        {more ? <div className="app-ask-more">{render(more)}</div> : null}
        {context ? <div className="whitespace-pre-wrap">{context}</div> : null}
      </div>
    </details>
  );
}

const PROGRAM_OUTCOME_PROSE_CLASS =
  "text-[14.5px] font-normal leading-[1.65] text-foreground [overflow-wrap:anywhere] [&>.rich-message]:mt-0 [&>.rich-message]:text-[inherit] [&>.rich-message]:leading-[inherit] [&_:is(p,ul,ol)]:my-1.5 [&_:is(p,ul,ol):first-child]:mt-0 [&_:is(p,ul,ol):last-child]:mb-0 [&_:is(h1,h2,h3,h4)]:mt-2.5 [&_:is(h1,h2,h3,h4)]:mb-1 [&_:is(h1,h2,h3,h4)]:text-[14px] [&_:is(h1,h2,h3,h4)]:font-semibold";

function splitLongOutcomeText(text: string): { lead: string; rest: string } | null {
  const trimmed = text.trim();
  const lines = trimmed.split("\n");
  if (lines.length <= 10 && visualWidthCh(trimmed) <= 900) return null;
  const paragraphs = trimmed.split(/\n[ \t]*\n/u);
  if (paragraphs.length > 1) {
    let leadLen = 0;
    const leadParts: string[] = [];
    for (const para of paragraphs) {
      if (leadParts.length > 0 && (leadLen + visualWidthCh(para) > 650 || leadParts.length >= 3)) break;
      leadParts.push(para);
      leadLen += visualWidthCh(para);
    }
    if (leadParts.length < paragraphs.length) {
      return {
        lead: leadParts.join("\n\n").trim(),
        rest: paragraphs.slice(leadParts.length).join("\n\n").trim(),
      };
    }
  }
  return null;
}

function ProgramTaskOutcomeBody({ text, render }: { text: string; render: (text: string) => ReactNode }) {
  const zh = useReaderLocale() === "zh";
  const split = splitLongOutcomeText(text);
  if (!split) {
    return (
      <div className={PROGRAM_OUTCOME_PROSE_CLASS} data-testid="norn-program-outcome">
        {render(text.trim())}
      </div>
    );
  }
  return (
    <div data-testid="norn-program-outcome">
      <div className={PROGRAM_OUTCOME_PROSE_CLASS}>{render(split.lead)}</div>
      <details className="group/outcome mt-2">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-[12px] font-medium text-[var(--app-panel-ink-faint,var(--muted-foreground))] transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
          <ChevronRight aria-hidden="true" className="size-3 shrink-0 transition-transform group-open/outcome:rotate-90" />
          <span className="group-open/outcome:hidden">{zh ? "展开完整报告" : "Show full report"}</span>
          <span className="hidden group-open/outcome:inline">{zh ? "收起" : "Collapse"}</span>
        </summary>
        <div className={cn("mt-2", PROGRAM_OUTCOME_PROSE_CLASS)}>{render(split.rest)}</div>
      </details>
    </div>
  );
}

function OptionRowList({
  options, multiple, inlineColStyle, inlineGrid = false, ariaLabel, busy, render, isChecked, isPending, onSelect, footer,
}: {
  options: readonly NornRequestOption[];
  multiple: boolean;
  inlineColStyle?: CSSProperties;
  inlineGrid?: boolean;
  ariaLabel?: string;
  busy: boolean;
  render: (text: string) => ReactNode;
  isChecked: (option: NornRequestOption) => boolean;
  isPending?: (option: NornRequestOption) => boolean;
  onSelect: (option: NornRequestOption) => void;
  footer?: ReactNode;
}) {
  const [previewOpen, setPreviewOpen] = useState<string | null>(null);
  return (
    <div className={PAPER_OPTION_LIST} style={inlineColStyle}
      role={ariaLabel ? (multiple ? "group" : "radiogroup") : undefined} aria-label={ariaLabel}>
      {options.map((option) => {
        const pending = isPending?.(option) ?? false;
        return (
          <RedexOptionRow
            key={option.value}
            option={option}
            multiple={multiple}
            inlineGrid={inlineGrid}
            checked={isChecked(option)}
            pending={pending}
            dimmed={Boolean(isPending) && busy && !pending}
            busy={busy}
            previewShown={previewOpen === option.value}
            onTogglePreview={() => setPreviewOpen((cur) => (cur === option.value ? null : option.value))}
            render={render}
            onSelect={() => onSelect(option)}
          />
        );
      })}
      {footer}
    </div>
  );
}

function LiveCursorPills({ cursors }: { cursors: readonly NornCardLiveCursor[] }) {
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5" data-testid="norn-card-live-cursors">
      {cursors.map((cursor) => {
        const actorKey = `${cursor.actorKind}:${cursor.actorId}`;
        return (
          <button
            key={actorKey}
            type="button"
            data-cursor-actor-key={actorKey}
            data-working-cursor-flag="true"
            onClick={cursor.onClick}
            className="max-md:hidden! inline-flex max-w-[220px] items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold text-white shadow-none transition-opacity hover:opacity-90"
            style={{ backgroundColor: cursor.color }}
            title={cursor.verbText ? `${cursor.label} · ${cursor.verbText}` : cursor.label}
          >
            <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-white/90" aria-hidden="true" />
            <span className="truncate">{cursor.label}</span>
            {cursor.verbText ? <span className="truncate font-medium text-white/85">· {cursor.verbText}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

function MultiCheckboxMark({ checked, muted = false }: { checked: boolean; muted?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "mt-[3px] inline-flex size-[14px] shrink-0 items-center justify-center rounded-[3.5px] border-[1.5px] transition-colors duration-150",
        checked
          ? "border-[var(--app-ask-ink)] bg-[var(--app-ask-ink)] text-[var(--app-panel-paper,white)]"
          : muted
            ? "border-foreground/20 bg-transparent"
            : "border-foreground/28 bg-transparent group-hover/redex-opt:border-[var(--app-ask-ink)]",
      )}
    >
      {checked ? <Check className="size-2.5" strokeWidth={3} /> : null}
    </span>
  );
}

function RedexOptionRow({
  option, multiple, inlineGrid = false, checked, pending = false, dimmed = false, busy, previewShown, onTogglePreview, render, onSelect,
}: {
  option: NornRequestOption;
  multiple: boolean;
  inlineGrid?: boolean;
  checked: boolean;
  pending?: boolean;
  dimmed?: boolean;
  busy: boolean;
  previewShown: boolean;
  onTogglePreview: () => void;
  render: (text: string) => ReactNode;
  onSelect: () => void;
}) {
  const readerLocale = useReaderLocale();
  const savingTag = (className?: string) => (
    <span data-redex-option-saving="true" className={cn("text-[11px] font-medium text-[var(--app-ask-ink)]", className)}>
      {readerLocale === "zh" ? "保存中…" : "Saving…"}
    </span>
  );
  return (
    <div className="app-redex-option-wrap">
      <div className="-mx-2 flex min-w-0 items-stretch gap-1">
        <button
          type="button"
          disabled={busy}
          role={multiple ? "checkbox" : "radio"}
          aria-checked={checked || pending}
          data-redex-option-pending={pending ? "true" : undefined}
          onClick={onSelect}
          className={cn(
            pending || checked ? PAPER_OPTION_ACTIVE : PAPER_OPTION_ROW,
            "group/redex-opt flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 text-left transition-[background-color,opacity] duration-150 focus-visible:outline-none focus-visible:bg-[color-mix(in_oklch,var(--app-ask-ink)_9%,transparent)]",
            !busy && !checked && !pending && "hover:bg-[color-mix(in_oklch,var(--foreground)_4.5%,transparent)]",
            busy && "disabled:cursor-wait",
            dimmed && "opacity-50",
          )}
        >
          {pending ? (
            <AnimatedIcon icon={Loader2} className="mt-[3px] size-3.5 shrink-0 animate-spin text-[var(--app-ask-ink)]" aria-hidden="true" />
          ) : multiple ? (
            <MultiCheckboxMark checked={checked} />
          ) : null}
          <span className={cn(
            "min-w-0 flex-1 flex flex-col gap-0.5",
            inlineGrid && "sm:grid sm:grid-cols-[var(--ask-opt-col)_minmax(0,1fr)] sm:items-baseline sm:gap-x-3 sm:gap-y-0",
          )}>
            <span className="flex flex-wrap items-baseline gap-1.5">
              <span data-redex-option-label="true" className={cn(
                "text-[14px] leading-[1.45]",
                INLINE_CODE_CLASS,
                option.recommended ? "font-semibold text-[var(--app-ask-ink)]" : "font-medium text-foreground",
              )}>
                <InlineRowPreview text={option.label} />
              </span>
              {option.recommended ? <span className="text-[11px] font-normal text-[var(--app-ask-ink)] opacity-70">{readerLocale === "zh" ? "推荐" : "Recommended"}</span> : null}
              {pending && !inlineGrid ? savingTag("ml-auto") : null}
            </span>
            {option.description ? (
              <span className="flex min-w-0 items-baseline justify-between gap-2 text-[13px] leading-[1.45] text-[var(--app-panel-ink-muted,var(--muted-foreground))]">
                <span className={cn("min-w-0", INLINE_CODE_CLASS)}><InlineRowPreview text={option.description} /></span>
                {pending && inlineGrid ? savingTag("shrink-0") : null}
              </span>
            ) : pending && inlineGrid ? savingTag() : null}
          </span>
        </button>
        {option.preview ? (
          <button
            type="button"
            disabled={busy}
            aria-expanded={previewShown}
            onClick={onTogglePreview}
            title="Toggle preview"
            className="shrink-0 self-start rounded-[6px] px-2 py-1.5 text-[11.5px] font-normal text-[var(--app-panel-ink-faint,var(--muted-foreground))] transition-colors hover:bg-foreground/[0.045] hover:text-foreground"
          >
            <Eye className="size-3.5" />
          </button>
        ) : null}
      </div>
      {option.preview && previewShown ? (
        <div className="mt-1 mb-1 ml-3 rounded-[6px] bg-foreground/[0.035] px-3 py-2 text-[12.5px] leading-relaxed [&>.rich-message]:mt-0 [&>.rich-message]:text-[inherit] [&>.rich-message]:leading-[inherit]">
          {render(option.preview)}
        </div>
      ) : null}
    </div>
  );
}

function ResolutionActorBadge({ resolution, fallbackKind, actorLabel, isTimeoutDefault }: {
  resolution?: NornRequestResolution;
  fallbackKind: "person" | "agent";
  actorLabel: string;
  isTimeoutDefault: boolean;
}) {
  const zh = useReaderLocale() === "zh";
  const actorKind = resolution?.actorKind ?? fallbackKind;
  const isAi = actorKind === "agent";
  return (
    <>
      <span
        className={cn(
          "text-[11.5px] font-normal",
          isAi ? "text-[var(--m-ink-attention,var(--accent))]" : "text-[var(--app-panel-ink-faint,var(--muted-foreground))]",
        )}
        data-actor-kind={actorKind}
      >
        {isTimeoutDefault ? (zh ? "到期默认" : "Default on timeout") : isAi ? `${actorLabel} (AI)` : actorLabel}
        {resolution?.delegatedBy
          ? (zh ? ` · 受 ${resolution.delegatedBy.replace(/^@/u, "")} 委托` : ` · delegated by ${resolution.delegatedBy.replace(/^@/u, "")}`)
          : ""}
      </span>
      {resolution?.revised ? (
        <span className="text-[11px] font-normal text-[var(--app-panel-ink-faint,var(--muted-foreground))]" data-redex-revised="true">
          {zh ? "· 已修订" : "· Revised"}
        </span>
      ) : null}
    </>
  );
}

function SettledFooter({
  previousText, currentText, collapseUnselected, unselectedCount = 0, showUnselected = false,
  onToggleUnselected, canRevise, onRevise, proofMessageId, onJumpToMessage,
}: {
  previousText?: string;
  currentText?: string;
  collapseUnselected?: boolean;
  unselectedCount?: number;
  showUnselected?: boolean;
  onToggleUnselected?: () => void;
  canRevise: boolean;
  onRevise: () => void;
  proofMessageId?: string;
  onJumpToMessage?: (messageId: string) => void;
}) {
  const zh = useReaderLocale() === "zh";
  const showPrevious = Boolean(previousText && previousText !== currentText);
  const actions: Array<{ label: string; onClick: () => void }> = [
    ...(collapseUnselected && onToggleUnselected
      ? [{
        label: showUnselected
          ? (zh ? "收起备选" : "Hide other options")
          : (zh ? `其余 ${unselectedCount} 个备选` : `${unselectedCount} more ${unselectedCount === 1 ? "option" : "options"}`),
        onClick: onToggleUnselected,
      }]
      : []),
    ...(canRevise ? [{ label: zh ? "修订选择" : "Revise choice", onClick: onRevise }] : []),
    ...(proofMessageId && onJumpToMessage
      ? [{ label: zh ? "查看 AI 依据 ↗" : "View AI rationale ↗", onClick: () => onJumpToMessage(proofMessageId) }]
      : []),
  ];
  if (!showPrevious && actions.length === 0) return null;
  return (
    <>
      {showPrevious && (
        <div className="text-[12px] text-[var(--app-panel-ink-faint,var(--muted-foreground))] [overflow-wrap:anywhere]">
          {zh ? `原选择：${previousText}` : `Previous choice: ${previousText}`}
        </div>
      )}
      {actions.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 pt-0.5">
          {actions.map((action) => (
            <button key={action.label} type="button" onClick={action.onClick} className={SETTLED_ACTION_CLASS}>
              {action.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function MultiQuestionForm({ questions, initialSelections, busy, render, submitLabel, onCancel, onSubmit }: {
  questions: readonly NornRequestFormQuestion[];
  initialSelections?: Record<string, string[]>;
  busy: boolean;
  render: (text: string) => ReactNode;
  submitLabel: string;
  onCancel?: () => void;
  onSubmit: (text: string, selectedValues: string[], answers: Record<string, string[]>) => void;
}) {
  const zh = useReaderLocale() === "zh";
  const { selected, other, toggle, setOtherValue } = useMultiQuestionAnswers(initialSelections);

  function valuesFor(question: NornRequestFormQuestion): string[] {
    const picked = selected[question.id] ?? [];
    const custom = other[question.id]?.trim();
    return custom ? [...picked, custom] : picked;
  }

  const answeredCount = questions.filter((q) => valuesFor(q).length > 0).length;
  const allAnswered = answeredCount === questions.length;

  function submitForm() {
    const answers: Record<string, string[]> = {};
    const flatValues: string[] = [];
    const summaryParts: string[] = [];
    for (const question of questions) {
      const vals = valuesFor(question);
      if (vals.length === 0) return;
      answers[question.id] = vals;
      flatValues.push(...vals);
      summaryParts.push(`${question.header ?? question.label}: ${vals.join(", ")}`);
    }
    onSubmit(summaryParts.join("\n"), flatValues, answers);
  }

  return (
    <div className="flex flex-col gap-3" data-testid="norn-multi-question-form">
      <QuestionProgressPills
        variant="norn"
        dataTestId="norn-form-progress"
        items={questions.map((q, idx) => ({ id: q.id, label: q.header ?? `Q${idx + 1}`, done: valuesFor(q).length > 0 }))}
      />
      {questions.map((question, idx) => {
        const multiple = question.selectionMode === "multiple";
        const picked = selected[question.id] ?? [];
        return (
          <div key={question.id} className="flex flex-col gap-1.5" role={multiple ? "group" : "radiogroup"} aria-label={question.label}>
            <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold text-foreground">
              <span className="rounded-[4px] bg-foreground/[0.06] px-1.5 py-[1px] text-[11px] font-semibold text-muted-foreground">
                {question.header ?? `Q${idx + 1}`}
              </span>
              <span>{question.label}</span>
            </div>
            <OptionRowList
              options={question.options}
              multiple={multiple}
              busy={busy}
              render={render}
              isChecked={(option) => picked.includes(option.value)}
              onSelect={(option) => toggle(question.id, option.value, multiple)}
              footer={question.allowOther ? (
                <PaperOtherInput
                  value={other[question.id] ?? ""}
                  disabled={busy}
                  placeholder={zh ? "其他，直接输入…" : "Other, type directly…"}
                  ariaLabel={`${question.header ?? question.label} other`}
                  inputClassName="text-[13px]"
                  onChange={(value) => setOtherValue(question.id, value)}
                  onEnterSubmit={allAnswered ? submitForm : undefined}
                />
              ) : null}
            />
          </div>
        );
      })}
      <div className="flex items-center gap-2 pt-0.5">
        <ActionButton busy={busy} disabled={busy || !allAnswered} icon={Check} onClick={submitForm}>
          {`${submitLabel} (${answeredCount}/${questions.length})`}
        </ActionButton>
        {onCancel && <ActionButton variant="quiet" disabled={busy} onClick={onCancel}>{zh ? "取消" : "Cancel"}</ActionButton>}
      </div>
    </div>
  );
}

function SettledChosenRow({ label, description, actorBadge }: {
  label: ReactNode;
  description?: string;
  actorBadge: ReactNode;
}) {
  return (
    <li data-redex-option="chosen">
      <div className={cn(PAPER_OPTION_CHOSEN, "-mx-2 flex min-w-0 items-start gap-2")}>
        <Check className="mt-[3px] size-3.5 shrink-0 text-foreground" strokeWidth={2.25} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-2">
            <span className="text-[13.5px] font-medium text-foreground">{label}</span>
            {actorBadge}
          </span>
          {description ? (
            <span className="mt-0.5 block text-[12.5px] leading-[1.45] text-[var(--app-panel-ink-muted,var(--muted-foreground))]">
              {description}
            </span>
          ) : null}
        </span>
      </div>
    </li>
  );
}

function StaticOptionRow({ option, multiple, muted, dataState }: {
  option: NornRequestOption;
  multiple: boolean;
  muted: boolean;
  dataState?: string;
}) {
  return (
    <li {...(dataState ? { "data-redex-option": dataState } : {})}
      className={cn("flex min-w-0 items-start gap-2 py-1", muted ? "opacity-45" : "opacity-85")}>
      {multiple ? <MultiCheckboxMark checked={false} muted /> : null}
      <span className="min-w-0 flex-1">
        <span className={cn(muted ? "text-[13px] font-normal" : "text-[13.5px] font-medium", "text-foreground")}>
          {option.label}
        </span>
        {option.description ? (
          <span className="mt-0.5 block text-[12.5px] leading-[1.45] text-[var(--app-panel-ink-muted,var(--muted-foreground))]">
            {option.description}
          </span>
        ) : null}
      </span>
    </li>
  );
}

/** Posts to one of a request's routes; the Hub's refusal, if it gave one. */
export async function postNornRequest(
  fetch: typeof globalThis.fetch,
  token: string | null | undefined,
  url: string,
  body: unknown,
): Promise<string | undefined> {
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw await errorFromResponse(response);
  return ((await response.json()) as { refusal?: string }).refusal;
}

function TakeBack({ requestRef, onTakeBack }: {
  requestRef: string;
  onTakeBack: () => Promise<string | undefined>;
}) {
  const { found } = useNornRequest(requestRef);
  const [state, setState] = useState<{ busy?: boolean; done?: boolean; error?: string }>({});
  if (state.done) {
    return <div className="mt-2 text-[13px] text-muted-foreground">You took it back: it comes to you again here.</div>;
  }
  if (!found?.yoursToTakeBack) return null;
  return (
    <div className="mt-2 flex items-center gap-2">
      <ActionButton variant="secondary" busy={Boolean(state.busy)} disabled={Boolean(state.busy)} icon={Undo2} onClick={() => {
        setState({ busy: true });
        void onTakeBack().then(
          (refusal) => setState(refusal ? { error: refusal } : { done: true }),
          (err: unknown) => setState({
            error: userErrorMessage(err, "Couldn't take the request back") ?? "Couldn't take the request back",
          }),
        );
      }}>
        Take back
      </ActionButton>
      {state.error && <span className="text-[13px] text-destructive">{state.error}</span>}
    </div>
  );
}
