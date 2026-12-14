"use client";

// A question an Agent's harness asks through its own protocol (Claude's
// AskUserQuestion, Codex's request_user_input, an ACP elicitation). The Run
// parks the harness's request and posts it as this card; the answer goes back
// as a reply the Run hands to that request, so the harness continues its turn.

import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowUp, Check, Square, SquareCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { isEnterSubmitKeyDown } from "@/lib/ime-keydown";
import { sameValue } from "@/lib/same-value";
import { actionClass } from "@/components/ui/action-tone";
import { AskCard, HandleInSidePanelButton } from "./ask-card";
import type { QuestionnaireState } from "@xmatrix/protocol";
import type { TimelineItem } from "./workspace-shell-message-model";

const QUESTIONNAIRE_KIND = "xmatrix.questionnaire.v1";
const QUESTIONNAIRE_ANSWER_KIND = "xmatrix.questionnaire_answer.v1";

type QuestionnaireOption = {
  id: string;
  label: string;
  description?: string;
  preview?: string;
};

type QuestionnaireQuestion = {
  id: string;
  label: string;
  header?: string;
  selectionMode: "single" | "multiple";
  allowOther: boolean;
  options: QuestionnaireOption[];
};

type QuestionnaireMetadata = {
  kind: typeof QUESTIONNAIRE_KIND;
  harness?: string;
  requestKey?: string;
  questions: QuestionnaireQuestion[];
};

/** What a person sends from a card: readable text and, per question id, the
 * labels they picked or the text they typed. */
export type QuestionnaireAnswer = {
  body: string;
  requestKey?: string;
  answers: Record<string, string[]>;
};

export function questionnaireAnswerPayload(message: TimelineItem, answer: QuestionnaireAnswer) {
  return {
    body: answer.body,
    replyToMessageId: message.messageId,
    metadata: {
      kind: QUESTIONNAIRE_ANSWER_KIND,
      questionnaireMessageId: message.messageId,
      ...(answer.requestKey ? { requestKey: answer.requestKey } : {}),
      answers: answer.answers,
    },
  };
}

function trimmed(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function questionnaireMetadata(metadata: Record<string, unknown> | undefined): QuestionnaireMetadata | null {
  if (!metadata || metadata.kind !== QUESTIONNAIRE_KIND) return null;
  const rawQuestions = Array.isArray(metadata.questions) ? metadata.questions : [];
  const questions = rawQuestions.flatMap((item, index): QuestionnaireQuestion[] => {
    if (!item || typeof item !== "object") return [];
    const record = item as Record<string, unknown>;
    const label = trimmed(record.label);
    if (!label) return [];
    const options = (Array.isArray(record.options) ? record.options : []).flatMap(
      (option, optionIndex): QuestionnaireOption[] => {
        if (!option || typeof option !== "object") return [];
        const optionRecord = option as Record<string, unknown>;
        const optionLabel = trimmed(optionRecord.label);
        if (!optionLabel) return [];
        return [{
          id: trimmed(optionRecord.id) || `o${optionIndex + 1}`,
          label: optionLabel,
          description: trimmed(optionRecord.description) || undefined,
          preview: trimmed(optionRecord.preview) || undefined,
        }];
      }
    );
    return [{
      id: trimmed(record.id) || `q${index + 1}`,
      label,
      header: trimmed(record.header) || undefined,
      selectionMode: record.selectionMode === "multiple" ? "multiple" : "single",
      // A card from before `allowOther` existed only offered its options,
      // unless it had none.
      allowOther: record.allowOther === true || options.length === 0,
      options,
    }];
  });
  if (questions.length === 0) return null;
  return {
    kind: QUESTIONNAIRE_KIND,
    harness: trimmed(metadata.harness) || undefined,
    // Claude cards from before `requestKey` named their tool use instead.
    requestKey: trimmed(metadata.requestKey) || trimmed(metadata.toolUseId) || undefined,
    questions,
  };
}

/**
 * How each card in the loaded timeline was settled since it was read: the
 * answer sent from it, or the Hub's notice that its question was withdrawn.
 * A history read already carries the Hub's state on the card itself.
 */
const SettledQuestionnaires = createContext<ReadonlyMap<string, QuestionnaireState>>(new Map());

function answersOf(value: unknown): Record<string, string[]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([id, values]) => [
    id,
    Array.isArray(values) ? values.map(trimmed).filter(Boolean) : [],
  ]));
}

/* A timeline that settled no card hands its cards the same empty map, so a
   new message does not ask every card in it again. */
const NO_SETTLEMENTS: ReadonlyMap<string, QuestionnaireState> = new Map();

export function AnsweredQuestionnairesProvider({ timeline, children }: { timeline: readonly TimelineItem[]; children: ReactNode }) {
  const heldRef = useRef<ReadonlyMap<string, QuestionnaireState>>(NO_SETTLEMENTS);
  const settled = useMemo(() => {
    const map = new Map<string, QuestionnaireState>();
    for (const item of timeline) {
      const metadata = item.metadata;
      if (metadata?.kind === QUESTIONNAIRE_ANSWER_KIND) {
        const cardId = trimmed(metadata.questionnaireMessageId);
        if (cardId && !map.has(cardId)) map.set(cardId, { state: "answered", answers: answersOf(metadata.answers) });
        continue;
      }
      // Only the Hub writes this key; a sender's own metadata cannot carry it.
      const withdrawn = metadata?.xmatrixQuestionnaireState as { messageId?: unknown; state?: unknown } | undefined;
      const cardId = trimmed(withdrawn?.messageId);
      if (cardId && withdrawn?.state === "cancelled" && !map.has(cardId)) map.set(cardId, { state: "cancelled" });
    }
    if (map.size === 0) {
      heldRef.current = NO_SETTLEMENTS;
      return NO_SETTLEMENTS;
    }
    const prev = heldRef.current;
    if (prev.size === map.size && sameValue(prev, map)) return prev;
    heldRef.current = map;
    return map;
  }, [timeline]);
  return <SettledQuestionnaires.Provider value={settled}>{children}</SettledQuestionnaires.Provider>;
}

export function QuestionnaireMessage({
  questionnaire,
  message,
  onAnswer,
  onHandleInSidePanel,
}: {
  questionnaire: QuestionnaireMetadata;
  message: TimelineItem;
  onAnswer: (message: TimelineItem, answer: QuestionnaireAnswer) => Promise<boolean>;
  onHandleInSidePanel?: () => void;
}) {
  const seen = useContext(SettledQuestionnaires).get(message.messageId ?? "");
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [other, setOther] = useState<Record<string, string>>({});
  const [sent, setSent] = useState<Record<string, string[]> | null>(null);
  // The Hub's state wins; a card settled after this read shows what settled it.
  const settled = message.questionnaireState ?? seen;
  const withdrawn = settled?.state === "cancelled";
  // Once answered, the card shows the answer it got and takes no other.
  const answers = settled?.state === "answered" ? (settled.answers ?? {}) : sent;

  function answerFor(question: QuestionnaireQuestion): string[] {
    const ids = selected[question.id] ?? [];
    const labels = question.options.filter((option) => ids.includes(option.id)).map((option) => option.label);
    const typed = (other[question.id] ?? "").trim();
    return typed ? [...labels, typed] : labels;
  }

  const canSubmit = !answers && !withdrawn && questionnaire.questions.every((question) => answerFor(question).length > 0);

  function toggle(question: QuestionnaireQuestion, option: QuestionnaireOption) {
    setSelected((current) => {
      const values = current[question.id] ?? [];
      if (question.selectionMode === "multiple") {
        return {
          ...current,
          [question.id]: values.includes(option.id) ? values.filter((value) => value !== option.id) : [...values, option.id],
        };
      }
      return { ...current, [question.id]: [option.id] };
    });
    // One answer per single-choice question: picking an option drops typed text.
    if (question.selectionMode === "single") setOther((current) => ({ ...current, [question.id]: "" }));
  }

  function typeOther(question: QuestionnaireQuestion, value: string) {
    setOther((current) => ({ ...current, [question.id]: value }));
    if (question.selectionMode === "single" && value.trim()) setSelected((current) => ({ ...current, [question.id]: [] }));
  }

  function submit() {
    const picked: Record<string, string[]> = {};
    const lines = questionnaire.questions.map((question) => {
      picked[question.id] = answerFor(question);
      const value = picked[question.id].join(", ");
      return questionnaire.questions.length === 1 ? value : `${question.label}: ${value}`;
    });
    setSent(picked);
    // A failed send reopens the card; the channel shows why.
    void onAnswer(message, { body: lines.join("\n"), requestKey: questionnaire.requestKey, answers: picked }).then((posted) => {
      if (!posted) setSent(null);
    });
  }

  const lone = questionnaire.questions.length === 1 ? questionnaire.questions[0] : undefined;
  return (
    <div data-questionnaire-card={answers ? "answered" : withdrawn ? "withdrawn" : "open"}>
      <AskCard
        who={questionnaire.harness ?? "Agent"}
        kind={lone?.header}
        open={!answers && !withdrawn}
        question={lone ? lone.label : `${questionnaire.questions.length} questions`}
        status={answers ? { tone: "settled", label: "Answered" } : withdrawn ? { tone: "settled", label: "Withdrawn" } : null}
      >
        <div className={lone ? undefined : "mt-2 space-y-3"}>
          {!lone && !answers && !withdrawn && (
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Questions progress">
              {questionnaire.questions.map((question, index) => {
                const done = answerFor(question).length > 0;
                return (
                  <span
                    key={question.id}
                    className={cn(
                      "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold",
                      done ? "bg-[var(--app-panel-paper,oklch(0.976_0.005_85))] ring-1 ring-inset ring-foreground/15 text-foreground" : "bg-foreground/[0.07] text-muted-foreground",
                    )}
                  >
                    {done ? <Check className="size-3" aria-hidden="true" /> : null}
                    {question.header ?? `Q${index + 1}`}
                  </span>
                );
              })}
            </div>
          )}
          {questionnaire.questions.map((question) => (
            <QuestionLines
              key={question.id}
              question={question}
              header={lone ? undefined : question.header}
              lone={Boolean(lone)}
              group={`${message.messageId || message.id}:${question.id}`}
              picked={selected[question.id] ?? []}
              typed={other[question.id] ?? ""}
              answer={answers ? (answers[question.id] ?? []) : withdrawn ? [] : undefined}
              readOnly={Boolean(onHandleInSidePanel)}
              onToggle={(option) => toggle(question, option)}
              onType={(value) => typeOther(question, value)}
              onSubmit={canSubmit ? submit : undefined}
            />
          ))}
        </div>
        {!answers && !withdrawn && (onHandleInSidePanel ? (
          <HandleInSidePanelButton onClick={onHandleInSidePanel} className="mt-2" />
        ) : (
          <button type="button" disabled={!canSubmit} onClick={submit}
            className={actionClass({ variant: "primary", size: "sm" }, "mt-2")}>
            <ArrowUp className="size-3.5" strokeWidth={2.5} />
            Send answer
          </button>
        ))}
      </AskCard>
    </div>
  );
}

/** One question: its prompt, then its options as paper lines. */
function QuestionLines({ question, header, lone, group, picked, typed, answer, readOnly = false, onToggle, onType, onSubmit }: {
  question: QuestionnaireQuestion;
  header?: string;
  /** The card's own question line already shows this prompt. */
  lone: boolean;
  group: string;
  picked: string[];
  typed: string;
  /** What the card was answered with; the lines no longer take input. */
  answer?: string[];
  /** When true (inline web-page popover), options are shown read-only with no interactive inputs. */
  readOnly?: boolean;
  onToggle: (option: QuestionnaireOption) => void;
  onType: (value: string) => void;
  onSubmit?: () => void;
}) {
  const multiple = question.selectionMode === "multiple";
  const known = new Set(question.options.map((option) => option.label));
  const typedAnswer = answer?.filter((value) => !known.has(value)).join(", ");
  const locked = Boolean(answer) || readOnly;
  return (
    <fieldset className="min-w-0" disabled={locked}>
      <legend className={lone ? "sr-only" : "text-[14px] font-semibold leading-snug"}>
        {header ? <span className="mr-1.5 text-[11.5px] font-medium text-[var(--app-panel-ink-faint,var(--muted-foreground))]">{header}</span> : null}
        {question.label}
      </legend>
      <ul className="mt-2 flex flex-col gap-0.5">
        {question.options.map((option) => {
          const chosen = answer ? answer.includes(option.label) : picked.includes(option.id);
          const Mark = chosen ? SquareCheck : Square;
          return (
            <li key={option.id}>
              <label
                className={cn(
                  "-mx-2 flex min-w-0 items-start gap-2 rounded-[6px] px-2 py-1.5 text-left transition-colors duration-150",
                  locked ? "cursor-default" : "cursor-pointer hover:bg-[color-mix(in_oklch,var(--foreground)_4.5%,transparent)]",
                  chosen && "bg-[color-mix(in_oklch,var(--foreground)_4.5%,transparent)]",
                  answer && !chosen && "opacity-45"
                )}
              >
                {!readOnly && (
                  <input
                    type={multiple ? "checkbox" : "radio"}
                    name={group}
                    checked={chosen}
                    onChange={() => onToggle(option)}
                    className="sr-only"
                  />
                )}
                {multiple ? (
                  <span className="app-tool-state-icon mt-[2px]" data-state={chosen ? "running" : "offline"} aria-hidden="true">
                    <Mark className="size-3.5" strokeWidth={1.75} />
                  </span>
                ) : null}
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-[14px] leading-[1.45]", chosen ? "font-semibold" : "font-medium")}>{option.label}</span>
                  {option.description ? (
                    <span className="mt-0.5 block truncate text-[13px] leading-[1.45] text-[var(--app-panel-ink-muted,var(--muted-foreground))]">{option.description}</span>
                  ) : null}
                  {option.preview ? (
                    <pre className="mt-1.5 overflow-x-auto rounded-[6px] bg-foreground/[0.035] px-2.5 py-1.5 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-foreground/90">
                      {option.preview}
                    </pre>
                  ) : null}
                </span>
                {chosen ? <Check className="mt-[3px] size-3.5 shrink-0" strokeWidth={2.25} aria-hidden="true" /> : null}
              </label>
            </li>
          );
        })}
        {answer ? (
          typedAnswer ? (
            <li>
              <span className="-mx-2 flex min-w-0 items-center gap-2 rounded-[6px] bg-[color-mix(in_oklch,var(--foreground)_4.5%,transparent)] px-2 py-1.5">
                <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium">{typedAnswer}</span>
                <Check className="size-3.5 shrink-0" strokeWidth={2.25} aria-hidden="true" />
              </span>
            </li>
          ) : null
        ) : !readOnly && question.allowOther ? (
          <li>
            <label className="-mx-2 flex min-w-0 items-center gap-2 rounded-[6px] px-2 py-1.5 transition-colors focus-within:bg-[color-mix(in_oklch,var(--foreground)_3.5%,transparent)]">
              <input
                type="text"
                value={typed}
                onChange={(event) => onType(event.target.value)}
                onKeyDown={(event) => {
                  if (!isEnterSubmitKeyDown(event) || !onSubmit) return;
                  event.preventDefault();
                  onSubmit();
                }}
                placeholder={question.options.length > 0 ? "Other…" : "Your answer"}
                aria-label={`${question.label}: ${question.options.length > 0 ? "other answer" : "answer"}`}
                className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-[var(--app-panel-ink-faint,var(--muted-foreground))]"
              />
            </label>
          </li>
        ) : null}
      </ul>
    </fieldset>
  );
}
