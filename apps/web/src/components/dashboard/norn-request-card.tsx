"use client";

import { useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  inferSelectedValuesFromAnswer,
  NORN_DELEGATED_NOTE,
  WEB_PROXY_ROUTES,
  type FaceOf,
  type NornRequestFormQuestion,
  type NornRequestOption,
  type NornRequestResolution,
} from "@xmatrix/protocol";
import {
  ArrowUp,
  Check,
  Eye,
  Forward,
  Loader2,
  Pencil,
  Undo2,
} from "lucide-react";

import { AskCard, AskError, HandleInSidePanelButton, type AskCardVisualState } from "./ask-card";
import { InlineRowPreview } from "./inline-row-preview";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { isEnterSubmitKeyDown } from "@/lib/ime-keydown";
import { userErrorMessage } from "@/lib/user-facing-error";
import { useXMatrixQueryFetch } from "@/lib/query/use-query-fetch";
import { errorFromResponse } from "@/lib/query/api-client";
import { actionClass } from "@/components/ui/action-tone";
import { cn } from "@/lib/utils";
import {
  nornRequestMetadata,
  nornRequestWords,
  takesWords,
  type NornRequestMetadata,
} from "./norn-request-metadata";
import { useNornRequest } from "./page-reference-chip";

export { nornRequestMetadata, nornRequestWords, takesWords, type NornRequestMetadata };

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

/** Concise lead paragraph for a settled freeform answer preview, keeping full Markdown reports readable inside the card. */
function settledAnswerPreviewText(text: string): string {
  const trimmed = text.trim();
  const { asked } = nornRequestWords(trimmed);
  return asked || trimmed;
}

function formatRequestDeadline(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/** Visual width estimate (CJK counts as 2ch, Latin as 1ch) for concise inline option alignment. */
function visualWidthCh(text: string): number {
  let width = 0;
  for (const ch of text) width += ch.charCodeAt(0) > 0x7f ? 2 : 1;
  return width;
}

function inlineOptionLabelColCh(options: readonly NornRequestOption[], multiple: boolean): number | null {
  if (multiple || options.length === 0) return null;
  if (!options.some((opt) => Boolean(opt.description))) return null;
  let maxCh = 0;
  for (const opt of options) {
    const w = visualWidthCh(opt.label) + (opt.recommended ? 5 : 0);
    if (w > 16) return null;
    if (w > maxCh) maxCh = w;
  }
  return Math.max(6, maxCh + 1);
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

type NornPendingTarget =
  | { kind: "option"; values: readonly string[] }
  | { kind: "suggestion"; value: string }
  | { kind: "decline" }
  | { kind: "other" }
  | { kind: "words" }
  | { kind: "form" }
  | { kind: "delegate" }
  | { kind: "revise" };

export interface NornCardSettledOutcome {
  readonly outcome: "answered" | "refused" | "delegated";
  readonly text: string;
  readonly delegatedTo?: string;
}

export function NornRequestCard({
  request,
  channelId,
  outcome,
  resolution,
  liveCursors,
  renderAttachedCursors,
  token,
  userId,
  render = (text) => text,
  collapseFreeformComposer = false,
  hideDeadlineFootnote = false,
  cardClassName,
  cardVisualState,
  cardTopRight,
  cardFooterLeft,
  cardDataTestId,
  cardDataOpen,
  onCardClick,
  onHandleInSidePanel,
  onJumpToMessage,
  onSettled,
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
  /** Renders collaborative cursors below the card so live thinking status never affects card layout. */
  renderAttachedCursors?: (cursors: readonly NornCardLiveCursor[]) => ReactNode;
  token?: string | null;
  userId: string;
  /** Compact list mode (e.g. Overview): keeps freeform `ask` inputs collapsed behind `Write…` until clicked. */
  collapseFreeformComposer?: boolean;
  /** Suppresses the deadline timestamp from the footer footnote when rendered in `cardTopRight`. */
  hideDeadlineFootnote?: boolean;
  cardClassName?: string;
  cardVisualState?: AskCardVisualState;
  cardTopRight?: ReactNode;
  cardFooterLeft?: ReactNode;
  cardDataTestId?: string;
  cardDataOpen?: boolean;
  onCardClick?: (event: ReactMouseEvent<HTMLElement>) => void;
  /** When set (e.g. inline web-page popover card), renders read-only with one button to answer in the side panel. */
  onHandleInSidePanel?: () => void;
  /** Optional jump handler for opening the Agent's proof-term reply message. */
  onJumpToMessage?: (messageId: string) => void;
  /** Optional callback fired right after the user settles this card so enclosing Norn code traces or Overview rows refresh immediately. */
  onSettled?: (settled: NornCardSettledOutcome) => void;
}) {
  const fetch = useXMatrixQueryFetch(userId);
  const [words, setWords] = useState("");
  const [otherText, setOtherText] = useState("");
  const [sent, setSent] = useState<{ note: string; resolution: NornRequestResolution } | null>(null);
  const [multiSelected, setMultiSelected] = useState<string[]>([]);
  const [previewOpen, setPreviewOpen] = useState<string | null>(null);
  const [showUnselected, setShowUnselected] = useState(false);
  const [revising, setRevising] = useState(false);
  const [reviseSelected, setReviseSelected] = useState<string[]>([]);
  const [reviseText, setReviseText] = useState("");
  const [reviseReason, setReviseReason] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);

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
        setRevising(false);
        setReviseReason("");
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
  const hasRichDetails = options.some((opt) => Boolean(opt.description || opt.preview || opt.recommended) || opt.label !== opt.value)
    || isMultiple
    || allowOther;

  const [picked, setPicked] = useState<string | null>(null);
  const writing = !isMultiQuestionForm && (options.length === 0 || picked !== null);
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

  function send(
    result: "answered" | "refused",
    text: string,
    selectedValues?: string[],
    answers?: Record<string, string[]>,
    pendingTarget?: NornPendingTarget,
  ) {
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
          ...(answers ? { formAnswers: answers } : {}),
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
      body: { outcome: result, text, ...(answers ? { answers } : {}) },
      note,
      resolution: optimisticResolution,
      settled: { outcome: result, text },
      failure: "Couldn't send your answer",
      ...(pendingTarget ? { pendingTarget } : {}),
    });
  }

  function submitRevision(
    answer: string,
    selectedValues?: string[],
    answers?: Record<string, string[]>,
  ) {
    const trimmed = answer.trim();
    if (!trimmed) return;
    const reason = reviseReason.trim();
    const previousText = effectiveResolution?.text;
    const actorLabel = request.holder.replace(/^@/u, "") || "You";
    reply.mutate({
      url: WEB_PROXY_ROUTES.channel_norn_request_reopen(channelId, request.ref),
      body: {
        answer: trimmed,
        ...(selectedValues?.length ? { selectedValues } : {}),
        ...(answers ? { answers } : {}),
        ...(reason ? { reason } : {}),
      },
      note: `${actorLabel} answered: ${trimmed}`,
      resolution: {
        status: "answered",
        actorKind: "person",
        actorLabel,
        actorId: userId,
        ...(selectedValues?.length ? { selectedValues } : {}),
        ...(answers ? { formAnswers: answers } : {}),
        text: trimmed,
        revised: true,
        ...(previousText && previousText !== trimmed ? { previousText } : {}),
      },
      settled: { outcome: "answered", text: trimmed },
      failure: "Couldn't send your answer",
      pendingTarget: { kind: "revise" },
    });
  }

  function submitMulti() {
    const selectedLabels = options
      .filter((opt) => multiSelected.includes(opt.value))
      .map((opt) => opt.value);
    const custom = otherText.trim();
    const parts = custom ? [...selectedLabels, custom] : selectedLabels;
    if (parts.length === 0) return;
    send("answered", parts.join(", "), selectedLabels, undefined, { kind: "option", values: selectedLabels });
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
      settled: { outcome: "delegated", text: why.trim() || who, delegatedTo: who },
      failure: "Couldn't delegate the request",
      pendingTarget: { kind: "delegate" },
    });
  }

  const toggleMulti = (value: string) => {
    setMultiSelected((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value]);
  };

  const isDeclinePending = pendingTarget?.kind === "decline";
  const decline = (
    <span className="flex items-center gap-2.5">
      {!request.delegatedBy && (
        <button
          type="button"
          disabled={busy}
          aria-expanded={delegating}
          onClick={() => setDelegating((shown) => !shown)}
          className={QUIET_CARD_ACTION}
        >
          Delegate…
        </button>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => void send("refused", words.trim() || (request.delegatedBy ? "Given back" : "Declined"), undefined, undefined, { kind: "decline" })}
        className={QUIET_CARD_ACTION}
      >
        {isDeclinePending ? <AnimatedIcon icon={Loader2} className="size-3 animate-spin" /> : null}
        {isDeclinePending
          ? (request.delegatedBy ? "Giving back…" : "Declining…")
          : (request.delegatedBy ? "Give back" : "Decline")}
      </button>
    </span>
  );

  const delegatedAway = isHolder && settledLabel?.startsWith(NORN_DELEGATED_NOTE) === true;

  // Determine tri-state visual treatment (`open` | `evaluating` | `settled`) & live AI cursors.
  // Keep collaborative cursors outside `<AskCard>` so thinking/tool status never squeezes or reflows card layout.
  const activeCursors = !isSettled && liveCursors?.length
    ? liveCursors.filter((cursor) => cursor.live)
    : [];
  const primaryActiveCursor = activeCursors[0];
  const visualState: AskCardVisualState = isSettled
    ? "settled"
    : cardVisualState ?? (isAgentHolder
      ? "evaluating"
      : open
        ? "open"
        : "settled");

  const attachedCursorsNode = liveCursors?.length
    ? renderAttachedCursors
      ? renderAttachedCursors(liveCursors)
      : activeCursors.length > 0
        ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5" data-testid="norn-card-live-cursors">
              {activeCursors.map((cursor) => {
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
          )
        : null
    : null;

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
  const canRevise = isSettled
    && !onHandleInSidePanel
    && Boolean(request.asker)
    && effectiveResolution?.status === "answered";

  const showSettledMultiForm = isSettled && !revising && isMultiQuestionForm && effectiveResolution?.status === "answered";
  const showSettledFreeform = isSettled
    && !revising
    && !isMultiQuestionForm
    && options.length === 0
    && Boolean(effectiveResolution?.text)
    && (isAiResolved || canRevise || Boolean(effectiveResolution?.revised));

  // When a dedicated settled box already displays the answer body below, keep the status chip concise
  // instead of repeating a multi-paragraph report on the metadata line.
  const statusChipLabel = settledLabel
    ? (showSettledFreeform || showSettledMultiForm) && effectiveResolution?.status === "answered"
      ? (settledLabel.startsWith("You answered")
        ? "You answered"
        : `${effectiveResolution.actorLabel} answered`)
      : settledLabel
    : undefined;
  const questionTone = request.verb === "run" || visualWidthCh(asked) > 140 ? "body" : "headline";

  const canSubmitMulti = multiSelected.length > 0 || otherText.trim().length > 0;
  const canSubmitRevision = !busy && (options.length > 0 ? (reviseSelected.length > 0 || Boolean(reviseText.trim())) : Boolean(reviseText.trim()));

  function handleSubmitRevision() {
    if (!canSubmitRevision) return;
    const parts = [
      ...options.filter((opt) => reviseSelected.includes(opt.value)).map((opt) => opt.value),
      ...(reviseText.trim() ? [reviseText.trim()] : []),
    ];
    submitRevision(parts.join(", "), reviseSelected);
  }

  function beginRevision() {
    setReviseSelected(settledSelectedValues);
    setReviseText(options.length > 0 ? "" : (effectiveResolution?.text ?? ""));
    setReviseReason("");
    setRevising(true);
  }

  const actorBadge = (
    <ResolutionActorBadge
      resolution={effectiveResolution}
      fallbackKind={request.holderKind}
      actorLabel={actorDisplayLabel}
      isTimeoutDefault={isTimeoutDefault}
    />
  );

  const settledFooter = (withCollapse = false) => (
    <SettledFooter
      previousText={effectiveResolution?.previousText}
      currentText={effectiveResolution?.text}
      collapseUnselected={withCollapse ? collapseUnselected : false}
      unselectedCount={withCollapse ? unselectedSettledOptions.length : 0}
      showUnselected={showUnselected}
      onToggleUnselected={withCollapse ? () => setShowUnselected((shown) => !shown) : undefined}
      canRevise={canRevise}
      onRevise={beginRevision}
      proofMessageId={isAiResolved ? effectiveResolution?.answerMessageId : undefined}
      onJumpToMessage={onJumpToMessage}
    />
  );

  const hasDetail = Boolean(request.delegatedBy || more || request.context);
  const inlineColCh = inlineOptionLabelColCh(options, isMultiple);
  const inlineColStyle: CSSProperties | undefined = inlineColCh
    ? ({ "--ask-opt-col": `${inlineColCh}ch` } as CSSProperties)
    : undefined;
  const deadlineFootnote = request.by && !isSettled
    ? hideDeadlineFootnote
      ? (request.otherwise ? `Without an answer by then: ${request.otherwise}.` : undefined)
      : `Closes ${formatRequestDeadline(request.by)}. ${request.otherwise ? `Without an answer by then: ${request.otherwise}.` : "Without an answer by then it counts as no reply."}`
    : undefined;
  const showCollapsedWriteTrigger = writing && collapseFreeformComposer && options.length === 0 && picked === null && !composerOpen;
  const cardNode = (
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
      questionTone={questionTone}
      className={cardClassName}
      dataTestId={cardDataTestId}
      dataOpen={cardDataOpen}
      onClick={onCardClick}
      question={<div className="app-ask-question [&>.rich-message]:mt-0 [&>.rich-message]:text-[inherit] [&>.rich-message]:leading-[inherit] [&_:is(p,li)]:m-0 [&_:is(p,li)]:[font:inherit] [&_:is(p,li)]:[letter-spacing:inherit]">{render(asked)}</div>}
      detail={hasDetail ? <>
        {request.delegatedBy && <div>{request.delegatedBy.replace(/^@/u, "")} delegated this to you: you answer it for them.</div>}
        {more && <div className="app-ask-more mt-1.5 text-[13.5px] leading-[1.55] text-foreground/85 [overflow-wrap:anywhere] [&>.rich-message]:mt-0 [&>.rich-message]:text-[inherit] [&>.rich-message]:leading-[inherit]">{render(more)}</div>}
        {request.context && <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">{request.context}</div>}
      </> : undefined}
      footnote={deadlineFootnote}
      status={statusChipLabel
        ? { tone: "settled", label: statusChipLabel }
        : isAgentHolder
          ? { tone: "secondary", label: primaryActiveCursor ? `${request.holder} evaluating` : `Waiting for ${request.holder}` }
          : !isHolder
            ? { tone: "secondary", label: `Waiting for ${request.holder}` }
            : busy
              ? { tone: "attention", label: pendingTarget?.kind === "delegate" ? "Delegating…" : "Saving…" }
              : options.length === 0 && !collapseFreeformComposer && { tone: "attention", label: "Waiting for your answer" }}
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
            <div className="mt-2.5 flex flex-col gap-2">
              {isMultiQuestionForm && (
                <MultiQuestionForm
                  questions={formQuestions}
                  busy={busy}
                  render={render}
                  submitLabel="确认提交"
                  onSubmit={(text, selectedValues, answers) => send("answered", text, selectedValues, answers, { kind: "form" })}
                />
              )}

              {!isMultiQuestionForm && options.length > 0 && !hasRichDetails && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5" aria-busy={busy || undefined}>
                  {options.map((option, index) => {
                    const isOptionPending = pendingTarget?.kind === "option" && pendingTarget.values.includes(option.value);
                    return (
                      <button
                        key={option.value}
                        type="button"
                        disabled={busy}
                        aria-pressed={option.takesWords ? picked === option.value : isOptionPending || undefined}
                        data-redex-option-pending={isOptionPending ? "true" : undefined}
                        onClick={() => (option.takesWords
                          ? pickWordsOption(option)
                          : void send("answered", option.value, [option.value], undefined, { kind: "option", values: [option.value] }))}
                        className={actionClass(
                          { variant: isOptionPending || index === 0 || picked === option.value ? "primary" : "secondary", size: "sm" },
                          cn("transition-opacity duration-150", busy && !isOptionPending && "opacity-50"),
                        )}
                      >
                        {isOptionPending ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : null}
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {!isMultiQuestionForm && options.length > 0 && hasRichDetails && (
                <div className="flex flex-col" aria-busy={busy || undefined}>
                  <div className={PAPER_OPTION_LIST} style={inlineColStyle} role={isMultiple ? "group" : "radiogroup"} aria-label={asked}>
                    {options.map((option) => {
                      const isOptionPending = pendingTarget?.kind === "option" && pendingTarget.values.includes(option.value);
                      return (
                        <RedexOptionRow
                          key={option.value}
                          option={option}
                          multiple={isMultiple}
                          inlineGrid={Boolean(inlineColCh)}
                          checked={isMultiple ? multiSelected.includes(option.value) : (picked === option.value || isOptionPending)}
                          pending={isOptionPending}
                          dimmed={busy && !isOptionPending}
                          busy={busy}
                          previewShown={previewOpen === option.value}
                          onTogglePreview={() => setPreviewOpen(previewOpen === option.value ? null : option.value)}
                          render={render}
                          onSelect={() => {
                            if (isMultiple) {
                              toggleMulti(option.value);
                            } else if (option.takesWords) {
                              pickWordsOption(option);
                            } else {
                              void send("answered", option.value, [option.value], undefined, { kind: "option", values: [option.value] });
                            }
                          }}
                        />
                      );
                    })}

                    {allowOther && (
                      <div
                        className="-mx-2 flex min-w-0 cursor-text items-center gap-2 rounded-[6px] px-2 py-1.5 transition-colors focus-within:bg-[color-mix(in_oklch,var(--foreground)_3.5%,transparent)]"
                        onClick={(event) => {
                          if (event.target instanceof Element && event.target.closest("button, input")) return;
                          event.currentTarget.querySelector<HTMLInputElement>("input")?.focus();
                        }}
                      >
                        <input
                          type="text"
                          value={otherText}
                          disabled={busy}
                          onChange={(event) => setOtherText(event.target.value)}
                          onKeyDown={(event) => {
                            if (!isEnterSubmitKeyDown(event) || busy) return;
                            if (!isMultiple && otherText.trim()) {
                              event.preventDefault();
                              void send("answered", otherText.trim(), undefined, undefined, { kind: "other" });
                            } else if (isMultiple && canSubmitMulti) {
                              event.preventDefault();
                              submitMulti();
                            }
                          }}
                          placeholder="其他，直接输入你的想法…"
                          aria-label="Other answer"
                          className="min-w-0 flex-1 bg-transparent text-[13.5px] text-foreground placeholder:text-[var(--app-panel-ink-faint,var(--muted-foreground))] focus:outline-none"
                        />
                        {!isMultiple && otherText.trim() ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void send("answered", otherText.trim(), undefined, undefined, { kind: "other" })}
                            className={actionClass({ variant: "primary", size: "icon-sm" }, "rounded-full")}
                            aria-label="Send other answer"
                          >
                            {busy ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <ArrowUp className="size-4" />}
                          </button>
                        ) : null}
                      </div>
                    )}
                  </div>

                  {isMultiple && (
                    <div className="mt-2.5 flex items-center gap-2">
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
              {!isMultiQuestionForm && options.length === 0 && request.suggestions?.length ? (
                <div className="flex flex-wrap items-center gap-1.5" aria-busy={busy || undefined}>
                  {request.suggestions.map((suggestion) => {
                    const isSuggestionPending = pendingTarget?.kind === "suggestion" && pendingTarget.value === suggestion;
                    return (
                      <button
                        key={suggestion}
                        type="button"
                        disabled={busy}
                        data-redex-option-pending={isSuggestionPending ? "true" : undefined}
                        onClick={() => void send("answered", suggestion, undefined, undefined, { kind: "suggestion", value: suggestion })}
                        className={cn(
                          "app-paper-tile inline-flex cursor-pointer items-center gap-1.5 px-2.5 py-1 text-[12.5px] font-medium text-foreground transition-[background-color,opacity] duration-150 disabled:cursor-wait",
                          isSuggestionPending && "bg-[color-mix(in_oklch,var(--app-ask-ink)_12%,transparent)]",
                          busy && !isSuggestionPending && "opacity-50",
                        )}
                      >
                        {isSuggestionPending ? <AnimatedIcon icon={Loader2} className="size-3 animate-spin text-[var(--app-ask-ink)]" /> : null}
                        {suggestion}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {showCollapsedWriteTrigger ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setComposerOpen(true);
                      requestAnimationFrame(() => field.current?.focus());
                    }}
                    className={actionClass({ variant: "primary", size: "sm" })}
                  >
                    <Pencil className="size-3.5" />
                    Write…
                  </button>
                </div>
              ) : writing ? (
                <div
                  className="app-ask-answer rounded-[8px] bg-[var(--app-panel-paper,oklch(0.976_0.005_85))] py-2 pr-2 pl-3 cursor-text [&_button]:cursor-pointer [&_textarea::placeholder]:text-muted-foreground [&_textarea::placeholder]:font-normal [&_textarea::placeholder]:opacity-100 flex min-w-0 items-start gap-2.5"
                  onClick={(event) => {
                    if (event.target instanceof Element && event.target.closest("button, textarea")) return;
                    field.current?.focus();
                  }}
                >
                  <span className="app-tool-state-icon mt-[3px]" data-state={words.trim() ? "running" : "attention"} aria-hidden="true">
                    <Pencil className="size-3.5" strokeWidth={1.75} />
                  </span>
                  <textarea
                    ref={field}
                    value={words}
                    disabled={busy}
                    rows={1}
                    onChange={(event) => setWords(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Escape" && collapseFreeformComposer && !busy) {
                        event.preventDefault();
                        if (picked !== null) {
                          setPicked(null);
                          setWords("");
                        } else {
                          setComposerOpen(false);
                        }
                        return;
                      }
                      if (!isEnterSubmitKeyDown(event)) return;
                      event.preventDefault();
                      if (!busy && words.trim()) {
                        void send("answered", words.trim(), undefined, undefined, { kind: "words" });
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
                    onClick={() => void send("answered", words.trim(), undefined, undefined, { kind: "words" })}
                    className={actionClass({ variant: "primary", size: "icon-sm" }, "rounded-full")}
                  >
                    {busy ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <ArrowUp className="size-4" />}
                  </button>
                </div>
              ) : null}
            </div>
          )}

          {/* Evaluating (Agent holds this request): show options or multi-question form being weighed read-only */}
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
                  {options.map((option) => (
                    <StaticOptionRow key={option.value} option={option} multiple={isMultiple} muted={false} />
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Crystallized Normal Form (Multi-question settled view) */}
          {showSettledMultiForm && (
            <div className="mt-2.5 flex flex-col gap-2" data-testid="norn-card-settled-state">
              <div className={PAPER_OPTION_LIST}>
                {formQuestions.map((question, idx) => {
                  const chosenValues = effectiveResolution.formAnswers?.[question.id] ?? [];
                  return (
                    <div key={question.id} className="py-[3px]">
                      <div className={cn(PAPER_OPTION_CHOSEN, "-mx-2 flex min-w-0 flex-col gap-1")}>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11.5px] font-semibold text-muted-foreground">
                            {question.header ?? `Q${idx + 1}`}
                          </span>
                          <span className="text-[13px] font-semibold text-foreground">{question.label}</span>
                          {idx === 0 && actorBadge}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium text-foreground [overflow-wrap:anywhere]">
                          <Check className="size-3.5 shrink-0 text-foreground" strokeWidth={2.25} aria-hidden="true" />
                          <span className="min-w-0">{chosenValues.length > 0 ? chosenValues.join(", ") : (effectiveResolution.text ?? "")}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {settledFooter()}
            </div>
          )}

          {/* Crystallized Normal Form (Settled state with explicit Human vs AI attribution) */}
          {showSettledComparison && !revising && (
            <div className="mt-2.5 flex flex-col gap-1.5" data-testid="norn-card-settled-state">
              <ul className={PAPER_OPTION_LIST}>
                {matchedSettledOptions.map((option) => (
                  <SettledChosenRow
                    key={option.value}
                    label={option.label}
                    description={option.description}
                    actorBadge={actorBadge}
                  />
                ))}

                {/* Custom "Other" or non-matching answer text */}
                {matchedSettledOptions.length === 0 && effectiveResolution?.text ? (
                  <SettledChosenRow
                    label={<span className="min-w-0 [overflow-wrap:anywhere] [&_:is(p,li)]:m-0 [&_:is(p,li)]:[font:inherit]">{render(effectiveResolution.text)}</span>}
                    actorBadge={actorBadge}
                  />
                ) : null}

                {/* Unselected options: inline when <= 3 total options, collapsible when > 3 */}
                {(!collapseUnselected || showUnselected) && unselectedSettledOptions.map((option) => (
                  <StaticOptionRow key={option.value} option={option} multiple={isMultiple} muted dataState="unselected" />
                ))}
              </ul>

              {settledFooter(true)}
            </div>
          )}

          {/* Settled freeform answer (AI or revised/revisable Human): keep concise normal form + revise / proof-term link */}
          {showSettledFreeform && effectiveResolution?.text && (
            <div className="mt-2 flex flex-col gap-1.5" data-testid="norn-card-settled-state">
              <div className={cn(PAPER_OPTION_CHOSEN, "-mx-2 flex min-w-0 items-start gap-2")}>
                <Check className="mt-[3px] size-3.5 shrink-0 text-foreground" strokeWidth={2.25} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">{actorBadge}</div>
                  <div className="mt-0.5 line-clamp-3 text-[13.5px] leading-[1.5] text-foreground [overflow-wrap:anywhere] [&_:is(p,li,h1,h2,h3,h4)]:m-0 [&_:is(p,li)]:[font:inherit] [&_:is(h1,h2,h3,h4)]:text-[inherit] [&_:is(h1,h2,h3,h4)]:font-semibold">
                    {render(settledAnswerPreviewText(effectiveResolution.text))}
                  </div>
                </div>
              </div>
              {settledFooter()}
            </div>
          )}

          {/* In-place revision mode on settled cards */}
          {revising && (
            <div className="mt-2.5 flex flex-col gap-2" data-testid="norn-card-revise-panel">
              {isMultiQuestionForm ? (
                <MultiQuestionForm
                  questions={formQuestions}
                  initialSelections={effectiveResolution?.formAnswers}
                  busy={busy}
                  render={render}
                  submitLabel="保存修订"
                  onCancel={() => setRevising(false)}
                  onSubmit={(text, selectedValues, answers) => submitRevision(text, selectedValues, answers)}
                />
              ) : (
                <>
                  {options.length > 0 && (
                    <div className={PAPER_OPTION_LIST} style={inlineColStyle} role={isMultiple ? "group" : "radiogroup"} aria-label={`修订：${asked}`}>
                      {options.map((option) => (
                        <RedexOptionRow
                          key={option.value}
                          option={option}
                          multiple={isMultiple}
                          inlineGrid={Boolean(inlineColCh)}
                          checked={reviseSelected.includes(option.value)}
                          busy={busy}
                          previewShown={previewOpen === option.value}
                          onTogglePreview={() => setPreviewOpen(previewOpen === option.value ? null : option.value)}
                          render={render}
                          onSelect={() => {
                            if (isMultiple) {
                              setReviseSelected((cur) => (cur.includes(option.value) ? cur.filter((item) => item !== option.value) : [...cur, option.value]));
                            } else {
                              setReviseSelected([option.value]);
                            }
                          }}
                        />
                      ))}
                    </div>
                  )}
                  {(options.length === 0 || allowOther) && (
                    <textarea
                      value={reviseText}
                      disabled={busy}
                      rows={2}
                      onChange={(event) => setReviseText(event.target.value)}
                      onKeyDown={(event) => {
                        if (!isEnterSubmitKeyDown(event)) return;
                        event.preventDefault();
                        handleSubmitRevision();
                      }}
                      placeholder={options.length > 0 ? "其他回答（可选）" : "输入修订后的回答…"}
                      aria-label="Revised answer"
                      className="rounded-[8px] bg-[var(--app-panel-paper,oklch(0.976_0.005_85))] px-3 py-2 text-[13.5px] text-foreground placeholder:text-muted-foreground focus:outline-none"
                    />
                  )}
                  <input
                    type="text"
                    value={reviseReason}
                    disabled={busy}
                    onChange={(event) => setReviseReason(event.target.value)}
                    onKeyDown={(event) => {
                      if (!isEnterSubmitKeyDown(event)) return;
                      event.preventDefault();
                      handleSubmitRevision();
                    }}
                    placeholder="修订原因（可选，将同步通知提问的 Agent）"
                    aria-label="Revision reason"
                    className="h-8 rounded-md border border-border bg-transparent px-2.5 text-[13px] text-foreground placeholder:text-muted-foreground"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!canSubmitRevision}
                      onClick={handleSubmitRevision}
                      className={actionClass({ variant: "primary", size: "sm" })}
                    >
                      {busy ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                      保存修订
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setRevising(false)}
                      className={actionClass({ variant: "quiet", size: "sm" })}
                    >
                      取消
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}
    </AskCard>
  );

  if (!attachedCursorsNode) return cardNode;
  return (
    <>
      {cardNode}
      {attachedCursorsNode}
    </>
  );
}

const QUIET_CARD_ACTION =
  "inline-flex cursor-pointer items-center gap-1 rounded-[5px] px-1 py-0.5 text-[12px] font-normal text-[var(--app-panel-ink-faint,var(--muted-foreground))] transition-colors hover:bg-foreground/[0.045] hover:text-foreground disabled:pointer-events-none disabled:opacity-45";
const PAPER_OPTION_LIST = "flex flex-col gap-0.5";
const PAPER_OPTION_ROW = "rounded-[6px] px-2 py-1.5 bg-transparent";
const PAPER_OPTION_ACTIVE = "rounded-[6px] px-2 py-1.5 bg-[color-mix(in_oklch,var(--app-ask-ink)_8%,transparent)]";
const PAPER_OPTION_CHOSEN = "rounded-[6px] px-2 py-1.5 bg-[color-mix(in_oklch,var(--foreground)_4.5%,transparent)]";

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
  option,
  multiple,
  inlineGrid = false,
  checked,
  pending = false,
  dimmed = false,
  busy,
  previewShown,
  onTogglePreview,
  render,
  onSelect,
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
          {pending
            ? <AnimatedIcon icon={Loader2} className="mt-[3px] size-3.5 shrink-0 animate-spin text-[var(--app-ask-ink)]" aria-hidden="true" />
            : multiple
              ? <MultiCheckboxMark checked={checked} />
              : null}
          <span
            className={cn(
              "min-w-0 flex-1",
              inlineGrid
                ? "flex flex-col gap-0.5 sm:grid sm:grid-cols-[var(--ask-opt-col)_minmax(0,1fr)] sm:items-baseline sm:gap-x-3 sm:gap-y-0"
                : "flex flex-col gap-0.5",
            )}
          >
            <span className="flex flex-wrap items-baseline gap-1.5">
              <span
                data-redex-option-label="true"
                className={cn(
                  "text-[14px] leading-[1.45] [&_code]:rounded-[4px] [&_code]:bg-[color-mix(in_oklch,var(--foreground)_5.5%,transparent)] [&_code]:px-[0.35em] [&_code]:font-mono [&_code]:text-[0.86em]",
                  option.recommended ? "font-semibold text-[var(--app-ask-ink)]" : "font-medium text-foreground",
                )}
              >
                <InlineRowPreview text={option.label} />
              </span>
              {option.recommended ? (
                <span className="text-[11px] font-normal text-[var(--app-ask-ink)] opacity-70">
                  推荐
                </span>
              ) : null}
              {pending && !inlineGrid ? (
                <span
                  data-redex-option-saving="true"
                  className="ml-auto text-[11px] font-medium text-[var(--app-ask-ink)]"
                >
                  保存中…
                </span>
              ) : null}
            </span>
            {option.description ? (
              <span className="flex min-w-0 items-baseline justify-between gap-2 text-[13px] leading-[1.45] text-[var(--app-panel-ink-muted,var(--muted-foreground))]">
                <span className="min-w-0 [&_code]:rounded-[4px] [&_code]:bg-[color-mix(in_oklch,var(--foreground)_5.5%,transparent)] [&_code]:px-[0.35em] [&_code]:font-mono [&_code]:text-[0.86em]">
                  <InlineRowPreview text={option.description} />
                </span>
                {pending && inlineGrid ? (
                  <span data-redex-option-saving="true" className="shrink-0 text-[11px] font-medium text-[var(--app-ask-ink)]">
                    保存中…
                  </span>
                ) : null}
              </span>
            ) : pending && inlineGrid ? (
              <span data-redex-option-saving="true" className="text-[11px] font-medium text-[var(--app-ask-ink)]">
                保存中…
              </span>
            ) : null}
          </span>
        </button>
        {option.preview ? (
          <button
            type="button"
            disabled={busy}
            aria-expanded={previewShown}
            onClick={onTogglePreview}
            className="shrink-0 self-start rounded-[6px] px-2 py-1.5 text-[11.5px] font-normal text-[var(--app-panel-ink-faint,var(--muted-foreground))] transition-colors hover:bg-foreground/[0.045] hover:text-foreground"
            title="Toggle preview"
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

function ResolutionActorBadge({
  resolution,
  fallbackKind,
  actorLabel,
  isTimeoutDefault,
}: {
  resolution?: NornRequestResolution;
  fallbackKind: "person" | "agent";
  actorLabel: string;
  isTimeoutDefault: boolean;
}) {
  const actorKind = resolution?.actorKind ?? fallbackKind;
  const isAi = actorKind === "agent";
  return (
    <>
      <span
        className={cn(
          "text-[11.5px] font-normal",
          isAi
            ? "text-[var(--m-ink-attention,var(--accent))]"
            : "text-[var(--app-panel-ink-faint,var(--muted-foreground))]",
        )}
        data-actor-kind={actorKind}
      >
        {isTimeoutDefault ? "到期默认" : isAi ? `${actorLabel} (AI)` : actorLabel}
        {resolution?.delegatedBy ? ` · 受 ${resolution.delegatedBy.replace(/^@/u, "")} 委托` : ""}
      </span>
      {resolution?.revised ? (
        <span
          className="text-[11px] font-normal text-[var(--app-panel-ink-faint,var(--muted-foreground))]"
          data-redex-revised="true"
        >
          · 已修订
        </span>
      ) : null}
    </>
  );
}

function SettledFooter({
  previousText,
  currentText,
  collapseUnselected,
  unselectedCount = 0,
  showUnselected = false,
  onToggleUnselected,
  canRevise,
  onRevise,
  proofMessageId,
  onJumpToMessage,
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
  const showPrevious = Boolean(previousText && previousText !== currentText);
  const showProof = Boolean(proofMessageId && onJumpToMessage);
  const showActions = Boolean(collapseUnselected || canRevise || showProof);
  if (!showPrevious && !showActions) return null;
  return (
    <>
      {showPrevious && <div className="text-[12px] text-[var(--app-panel-ink-faint,var(--muted-foreground))] [overflow-wrap:anywhere]">原选择：{previousText}</div>}
      {showActions && (
        <div className="flex flex-wrap items-center gap-3 pt-0.5">
          {collapseUnselected && onToggleUnselected && (
            <button
              type="button"
              onClick={onToggleUnselected}
              className="cursor-pointer text-[12px] font-normal text-[var(--app-panel-ink-faint,var(--muted-foreground))] transition-colors hover:text-foreground"
            >
              {showUnselected ? "收起备选" : `其余 ${unselectedCount} 个备选`}
            </button>
          )}
          {canRevise && (
            <button
              type="button"
              onClick={onRevise}
              className="cursor-pointer text-[12px] font-normal text-[var(--app-panel-ink-faint,var(--muted-foreground))] transition-colors hover:text-foreground"
            >
              修订选择
            </button>
          )}
          {showProof && (
            <button
              type="button"
              onClick={() => onJumpToMessage!(proofMessageId!)}
              className="cursor-pointer text-[12px] font-normal text-[var(--app-panel-ink-faint,var(--muted-foreground))] transition-colors hover:text-foreground"
            >
              查看 AI 依据 ↗
            </button>
          )}
        </div>
      )}
    </>
  );
}

function MultiQuestionForm({
  questions,
  initialSelections,
  busy,
  render,
  submitLabel,
  onCancel,
  onSubmit,
}: {
  questions: readonly NornRequestFormQuestion[];
  initialSelections?: Record<string, string[]>;
  busy: boolean;
  render: (text: string) => ReactNode;
  submitLabel: string;
  onCancel?: () => void;
  onSubmit: (text: string, selectedValues: string[], answers: Record<string, string[]>) => void;
}) {
  const [selections, setSelections] = useState<Record<string, string[]>>(() => initialSelections ?? {});
  const [others, setOthers] = useState<Record<string, string>>({});
  const [previewKey, setPreviewKey] = useState<string | null>(null);

  const valuesFor = (question: NornRequestFormQuestion): string[] => {
    const picked = selections[question.id] ?? [];
    const custom = others[question.id]?.trim();
    return custom ? [...picked, custom] : picked;
  };

  const answeredCount = questions.filter((q) => valuesFor(q).length > 0).length;
  const allAnswered = answeredCount === questions.length;

  const submitForm = () => {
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
  };

  return (
    <div className="flex flex-col gap-3" data-testid="norn-multi-question-form">
      <div className="flex flex-wrap items-center gap-1.5" data-testid="norn-form-progress">
        {questions.map((question, idx) => {
          const done = valuesFor(question).length > 0;
          return (
            <span
              key={question.id}
              data-question-answered={done ? "true" : "false"}
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                done
                  ? "bg-foreground/10 text-foreground"
                  : "bg-foreground/[0.04] text-muted-foreground",
              )}
            >
              {done ? <Check className="size-3" aria-hidden="true" /> : null}
              {question.header ?? `Q${idx + 1}`}
            </span>
          );
        })}
      </div>

      {questions.map((question, idx) => {
        const multiple = question.selectionMode === "multiple";
        const picked = selections[question.id] ?? [];
        return (
          <div key={question.id} className="flex flex-col gap-1.5" role={multiple ? "group" : "radiogroup"} aria-label={question.label}>
            <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold text-foreground">
              <span className="rounded-[4px] bg-foreground/[0.06] px-1.5 py-[1px] text-[11px] font-semibold text-muted-foreground">
                {question.header ?? `Q${idx + 1}`}
              </span>
              <span>{question.label}</span>
            </div>
            <div className={PAPER_OPTION_LIST}>
              {question.options.map((option) => {
                const pKey = `${question.id}:${option.value}`;
                return (
                  <RedexOptionRow
                    key={option.value}
                    option={option}
                    multiple={multiple}
                    checked={picked.includes(option.value)}
                    busy={busy}
                    previewShown={previewKey === pKey}
                    onTogglePreview={() => setPreviewKey(previewKey === pKey ? null : pKey)}
                    render={render}
                    onSelect={() => {
                      setSelections((cur) => {
                        const prev = cur[question.id] ?? [];
                        const next = multiple
                          ? (prev.includes(option.value) ? prev.filter((item) => item !== option.value) : [...prev, option.value])
                          : [option.value];
                        return { ...cur, [question.id]: next };
                      });
                    }}
                  />
                );
              })}
              {question.allowOther && (
                <div className="-mx-2 flex min-w-0 items-center gap-2 rounded-[6px] px-2 py-1.5 transition-colors focus-within:bg-[color-mix(in_oklch,var(--foreground)_3.5%,transparent)]">
                  <input
                    type="text"
                    value={others[question.id] ?? ""}
                    disabled={busy}
                    onChange={(event) => setOthers((cur) => ({ ...cur, [question.id]: event.target.value }))}
                    onKeyDown={(event) => {
                      if (!isEnterSubmitKeyDown(event)) return;
                      if (!busy && allAnswered) {
                        event.preventDefault();
                        submitForm();
                      }
                    }}
                    placeholder="其他，直接输入…"
                    aria-label={`${question.header ?? question.label} other`}
                    className="min-w-0 flex-1 bg-transparent text-[13px] text-foreground placeholder:text-[var(--app-panel-ink-faint,var(--muted-foreground))] focus:outline-none"
                  />
                </div>
              )}
            </div>
          </div>
        );
      })}

      <div className="flex items-center gap-2 pt-0.5">
        <button
          type="button"
          disabled={busy || !allAnswered}
          onClick={submitForm}
          className={actionClass({ variant: "primary", size: "sm" })}
        >
          {busy ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
          {`${submitLabel} (${answeredCount}/${questions.length})`}
        </button>
        {onCancel && (
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className={actionClass({ variant: "quiet", size: "sm" })}
          >
            取消
          </button>
        )}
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
            <span className="mt-0.5 block text-[12.5px] leading-[1.45] text-[var(--app-panel-ink-muted,var(--muted-foreground))]">{description}</span>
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
    <li
      {...(dataState ? { "data-redex-option": dataState } : {})}
      className={cn("flex min-w-0 items-start gap-2 py-1", muted ? "opacity-45" : "opacity-85")}
    >
      {multiple ? <MultiCheckboxMark checked={false} muted /> : null}
      <span className="min-w-0 flex-1">
        <span className={cn(muted ? "text-[13px] font-normal" : "text-[13.5px] font-medium", "text-foreground")}>
          {option.label}
        </span>
        {option.description ? (
          <span className="mt-0.5 block text-[12.5px] leading-[1.45] text-[var(--app-panel-ink-muted,var(--muted-foreground))]">{option.description}</span>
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
