"use client";

import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowUp, Check, Square, SquareCheck } from "lucide-react";
import { HARNESS_QUESTIONNAIRE_KIND, QUESTIONNAIRE_ANSWER_KIND, type QuestionnaireState } from "@xmatrix/protocol";

import { sameValue } from "@/lib/same-value";
import { cn } from "@/lib/utils";
import { AskCard, HandleInSidePanelButton } from "./ask-card";
import {
  ActionButton, PAPER_OPTION_CHOSEN, PaperOtherInput, QuestionProgressPills, useMultiQuestionAnswers,
} from "./request-card-primitives";
import type { TimelineItem } from "./workspace-shell-message-model";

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
  kind: typeof HARNESS_QUESTIONNAIRE_KIND;
  harness?: string;
  questions: QuestionnaireQuestion[];
};

/** A block edit carries only the choices. The Hub resolves the parked request. */
export type QuestionnaireAnswer = {
  answers: Record<string, string[]>;
};

function trimmed(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function questionnaireMetadata(metadata: Record<string, unknown> | undefined): QuestionnaireMetadata | null {
  if (!metadata || metadata.kind !== HARNESS_QUESTIONNAIRE_KIND) return null;
  const rawQuestions = Array.isArray(metadata.questions) ? metadata.questions : [];
  const questions = rawQuestions.flatMap((item, index): QuestionnaireQuestion[] => {
    if (!item || typeof item !== "object") return [];
    const record = item as Record<string, unknown>;
    const label = trimmed(record.label);
    if (!label) return [];
    const options = (Array.isArray(record.options) ? record.options : []).flatMap(
      (option, optionIndex): QuestionnaireOption[] => {
        if (!option || typeof option !== "object") return [];
        const opt = option as Record<string, unknown>;
        const optionLabel = trimmed(opt.label);
        if (!optionLabel) return [];
        return [{
          id: trimmed(opt.id) || `o${optionIndex + 1}`,
          label: optionLabel,
          description: trimmed(opt.description) || undefined,
          preview: trimmed(opt.preview) || undefined,
        }];
      },
    );
    return [{
      id: trimmed(record.id) || `q${index + 1}`,
      label,
      header: trimmed(record.header) || undefined,
      selectionMode: record.selectionMode === "multiple" ? "multiple" : "single",
      allowOther: record.allowOther === true || options.length === 0,
      options,
    }];
  });
  if (questions.length === 0) return null;
  return {
    kind: HARNESS_QUESTIONNAIRE_KIND,
    harness: trimmed(metadata.harness) || undefined,
    questions,
  };
}

const SettledQuestionnaires = createContext<ReadonlyMap<string, QuestionnaireState>>(new Map());

function answersOf(value: unknown): Record<string, string[]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([id, values]) => [
    id,
    Array.isArray(values) ? values.map(trimmed).filter(Boolean) : [],
  ]));
}

/* Reuse one empty map when a timeline settled no card, so remounts stay referentially stable. */
const NO_SETTLEMENTS: ReadonlyMap<string, QuestionnaireState> = new Map();

export function AnsweredQuestionnairesProvider({ timeline, children }: {
  timeline: readonly TimelineItem[];
  children: ReactNode;
}) {
  const heldRef = useRef<ReadonlyMap<string, QuestionnaireState>>(NO_SETTLEMENTS);
  const settled = useMemo(() => {
    const map = new Map<string, QuestionnaireState>();
    for (const { metadata } of timeline) {
      if (metadata?.kind === QUESTIONNAIRE_ANSWER_KIND) {
        const cardId = trimmed(metadata.questionnaireMessageId);
        if (cardId && !map.has(cardId)) map.set(cardId, { state: "answered", answers: answersOf(metadata.answers) });
        continue;
      }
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

export function QuestionnaireMessage({ questionnaire, message, onAnswer, onHandleInSidePanel }: {
  questionnaire: QuestionnaireMetadata;
  message: TimelineItem;
  onAnswer: (message: TimelineItem, answer: QuestionnaireAnswer) => Promise<boolean>;
  onHandleInSidePanel?: () => void;
}) {
  const seen = useContext(SettledQuestionnaires).get(message.messageId ?? "");
  const { selected, other, toggle, setOtherValue } = useMultiQuestionAnswers();
  const [sent, setSent] = useState<Record<string, string[]> | null>(null);
  const settled = message.questionnaireState ?? seen;
  const withdrawn = settled?.state === "cancelled";
  const answers = settled?.state === "answered" ? (settled.answers ?? {}) : sent;
  const open = !answers && !withdrawn;

  function answerFor(question: QuestionnaireQuestion): string[] {
    const ids = selected[question.id] ?? [];
    const labels = question.options.filter((opt) => ids.includes(opt.id)).map((opt) => opt.label);
    const typed = (other[question.id] ?? "").trim();
    return typed ? [...labels, typed] : labels;
  }

  const canSubmit = open && questionnaire.questions.every((question) => answerFor(question).length > 0);

  function submit() {
    const picked = Object.fromEntries(questionnaire.questions.map((question) => [question.id, answerFor(question)]));
    setSent(picked);
    void onAnswer(message, { answers: picked }).then((saved) => {
      if (!saved) setSent(null);
    });
  }

  const lone = questionnaire.questions.length === 1 ? questionnaire.questions[0] : undefined;
  return (
    <div data-questionnaire-card={answers ? "answered" : withdrawn ? "withdrawn" : "open"}>
      <AskCard
        who={questionnaire.harness ?? "Agent"}
        kind={lone?.header}
        open={open}
        question={lone ? lone.label : `${questionnaire.questions.length} questions`}
        status={answers ? { tone: "settled", label: "Answered" } : withdrawn ? { tone: "settled", label: "Withdrawn" } : null}
      >
        <div className={lone ? undefined : "mt-2 space-y-3"}>
          {!lone && open && (
            <QuestionProgressPills
              variant="questionnaire"
              ariaLabel="Questions progress"
              items={questionnaire.questions.map((question, index) => ({
                id: question.id,
                label: question.header ?? `Q${index + 1}`,
                done: answerFor(question).length > 0,
              }))}
            />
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
              onToggle={(option) => toggle(question.id, option.id, question.selectionMode === "multiple", true)}
              onType={(value) => setOtherValue(question.id, value, question.selectionMode === "single")}
              onSubmit={canSubmit ? submit : undefined}
            />
          ))}
        </div>
        {open && (onHandleInSidePanel ? (
          <HandleInSidePanelButton onClick={onHandleInSidePanel} className="mt-2" />
        ) : (
          <ActionButton disabled={!canSubmit} onClick={submit} icon={ArrowUp} iconStrokeWidth={2.5} className="mt-2">
            Send answer
          </ActionButton>
        ))}
      </AskCard>
    </div>
  );
}

function QuestionLines({
  question, header, lone, group, picked, typed, answer, readOnly = false, onToggle, onType, onSubmit,
}: {
  question: QuestionnaireQuestion;
  header?: string;
  lone: boolean;
  group: string;
  picked: string[];
  typed: string;
  answer?: string[];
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
              <label className={cn(
                "-mx-2 flex min-w-0 items-start gap-2 rounded-[6px] px-2 py-1.5 text-left transition-colors duration-150",
                locked ? "cursor-default" : "cursor-pointer hover:bg-[color-mix(in_oklch,var(--foreground)_4.5%,transparent)]",
                chosen && "bg-[color-mix(in_oklch,var(--foreground)_4.5%,transparent)]",
                answer && !chosen && "opacity-45",
              )}>
                {!readOnly && (
                  <input type={multiple ? "checkbox" : "radio"} name={group} checked={chosen} onChange={() => onToggle(option)} className="sr-only" />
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
              <span className={cn(PAPER_OPTION_CHOSEN, "-mx-2 flex min-w-0 items-center gap-2")}>
                <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium">{typedAnswer}</span>
                <Check className="size-3.5 shrink-0" strokeWidth={2.25} aria-hidden="true" />
              </span>
            </li>
          ) : null
        ) : !readOnly && question.allowOther ? (
          <li>
            <PaperOtherInput
              value={typed}
              placeholder={question.options.length > 0 ? "Other…" : "Your answer"}
              ariaLabel={`${question.label}: ${question.options.length > 0 ? "other answer" : "answer"}`}
              onChange={onType}
              onEnterSubmit={onSubmit}
            />
          </li>
        ) : null}
      </ul>
    </fieldset>
  );
}
