"use client";

import { useState, type ReactNode } from "react";
import { Check, Loader2, type LucideIcon } from "lucide-react";

import { actionClass } from "@/components/ui/action-tone";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { isEnterSubmitKeyDown } from "@/lib/ime-keydown";
import { cn } from "@/lib/utils";

export const QUIET_CARD_ACTION =
  "inline-flex cursor-pointer items-center gap-1 rounded-[5px] px-1 py-0.5 text-[12px] font-normal text-[var(--app-panel-ink-faint,var(--muted-foreground))] transition-colors hover:bg-foreground/[0.045] hover:text-foreground disabled:pointer-events-none disabled:opacity-45";
export const PAPER_OPTION_ROW = "rounded-[6px] px-2 py-1.5 bg-transparent";
export const PAPER_OPTION_ACTIVE = "rounded-[6px] px-2 py-1.5 bg-[color-mix(in_oklch,var(--app-ask-ink)_8%,transparent)]";
export const PAPER_OPTION_CHOSEN = "rounded-[6px] px-2 py-1.5 bg-[color-mix(in_oklch,var(--foreground)_4.5%,transparent)]";
export const PAPER_OTHER_ROW =
  "-mx-2 flex min-w-0 items-center gap-2 rounded-[6px] px-2 py-1.5 transition-colors focus-within:bg-[color-mix(in_oklch,var(--foreground)_3.5%,transparent)]";

export type ActionVariant = "primary" | "secondary" | "danger" | "quiet";
export type ActionSize = "sm" | "md" | "lg" | "icon-sm" | "icon" | "icon-lg";

export interface ActionButtonProps {
  variant?: ActionVariant;
  size?: ActionSize;
  type?: "button" | "submit";
  busy?: boolean;
  /** When true, spins `icon` in place while busy instead of swapping to Loader2. */
  spinIcon?: boolean;
  disabled?: boolean;
  icon?: LucideIcon;
  iconClassName?: string;
  iconStrokeWidth?: number;
  className?: string;
  onClick?: () => void;
  title?: string;
  ariaLabel?: string;
  children?: ReactNode;
}

/** Shared action button styled by the board/paper vocabulary with optional busy spinner. */
export function ActionButton({
  variant = "primary", size = "sm", type = "button", busy = false, spinIcon = false,
  disabled, icon: Icon, iconClassName = "size-3.5", iconStrokeWidth, className, onClick, title, ariaLabel, children,
}: ActionButtonProps) {
  return (
    <button type={type} disabled={disabled ?? busy} onClick={onClick} title={title} aria-label={ariaLabel}
      className={actionClass({ variant, size }, className)}>
      {busy && !spinIcon ? (
        <AnimatedIcon icon={Loader2} className={cn(iconClassName, "animate-spin")} />
      ) : Icon ? (
        spinIcon ? <AnimatedIcon icon={Icon} className={cn(iconClassName, busy && "animate-spin")} />
          : <Icon className={iconClassName} strokeWidth={iconStrokeWidth} />
      ) : null}
      {children}
    </button>
  );
}

/** Shared progress pills for multi-question request & harness questionnaire cards. */
export function QuestionProgressPills({ items, variant = "norn", ariaLabel, dataTestId }: {
  items: readonly { id: string; label: string; done: boolean }[];
  variant?: "norn" | "questionnaire";
  ariaLabel?: string;
  dataTestId?: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label={ariaLabel} data-testid={dataTestId}>
      {items.map((item) => (
        <span
          key={item.id}
          data-question-answered={variant === "norn" ? (item.done ? "true" : "false") : undefined}
          className={cn(
            "inline-flex items-center gap-1 px-2 py-0.5 text-[11px]",
            variant === "norn"
              ? cn("rounded-full font-semibold", item.done ? "bg-foreground/10 text-foreground" : "bg-foreground/[0.04] text-muted-foreground")
              : cn("rounded font-bold", item.done
                  ? "bg-[var(--app-panel-paper,oklch(0.976_0.005_85))] ring-1 ring-inset ring-foreground/15 text-foreground"
                  : "bg-foreground/[0.07] text-muted-foreground"),
          )}
        >
          {item.done ? <Check className="size-3" aria-hidden="true" /> : null}
          {item.label}
        </span>
      ))}
    </div>
  );
}

/** Shared freeform "Other…" text input row used across Norn cards and harness questionnaires. */
export function PaperOtherInput({
  value, disabled, placeholder, ariaLabel, inputClassName = "text-[13.5px]", wrapperClassName, onChange, onEnterSubmit, trailing,
}: {
  value: string;
  disabled?: boolean;
  placeholder: string;
  ariaLabel: string;
  inputClassName?: string;
  wrapperClassName?: string;
  onChange: (value: string) => void;
  onEnterSubmit?: () => void;
  trailing?: ReactNode;
}) {
  return (
    <div
      className={cn(PAPER_OTHER_ROW, wrapperClassName)}
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("button, input")) return;
        event.currentTarget.querySelector<HTMLInputElement>("input")?.focus();
      }}
    >
      <input
        type="text"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (!isEnterSubmitKeyDown(event) || disabled || !onEnterSubmit) return;
          event.preventDefault();
          onEnterSubmit();
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={cn(
          "min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-[var(--app-panel-ink-faint,var(--muted-foreground))]",
          inputClassName,
        )}
      />
      {trailing}
    </div>
  );
}

/** Shared multi-question selection + "other" freeform text state for harness questionnaires and Norn forms. */
export function useMultiQuestionAnswers(initialSelections?: Record<string, string[]>) {
  const [selected, setSelected] = useState<Record<string, string[]>>(() => initialSelections ?? {});
  const [other, setOther] = useState<Record<string, string>>({});

  function toggle(questionId: string, value: string, multiple: boolean, clearOtherOnSingle = false) {
    setSelected((current) => {
      const prev = current[questionId] ?? [];
      const next = multiple
        ? (prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value])
        : [value];
      return { ...current, [questionId]: next };
    });
    if (!multiple && clearOtherOnSingle) {
      setOther((current) => ({ ...current, [questionId]: "" }));
    }
  }

  function setOtherValue(questionId: string, value: string, clearSelectedOnSingle = false) {
    setOther((current) => ({ ...current, [questionId]: value }));
    if (clearSelectedOnSingle && value.trim()) {
      setSelected((current) => ({ ...current, [questionId]: [] }));
    }
  }

  return { selected, other, toggle, setOtherValue };
}
