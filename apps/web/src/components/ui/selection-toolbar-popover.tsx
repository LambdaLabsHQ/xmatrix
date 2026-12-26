"use client";

import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { Bold, Code2, Italic, Link2, MessageSquare, Strikethrough, X } from "lucide-react";
import { actionClass } from "@/components/ui/action-tone";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { useReaderLocale } from "@/lib/onboarding-locale";

export type SelectionFormatMark = "strong" | "em" | "code" | "strike";

export interface SelectionToolbarFormatting {
  readonly marks: Record<SelectionFormatMark, boolean>;
  readonly link: string | null;
  readonly onToggleMark: (mark: SelectionFormatMark) => void;
  readonly onOpenLink: () => void;
}

export interface SelectionToolbarAction {
  readonly label: string;
  readonly icon?: ReactNode;
  readonly ariaLabel?: string;
  readonly title?: string;
  readonly dataAction?: string;
  readonly onMouseDown?: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  readonly onClick: (event: ReactMouseEvent<HTMLButtonElement>) => void;
}

function SelectionFormatButton({
  label,
  active = false,
  onRun,
  children,
}: {
  readonly label: string;
  readonly active?: boolean;
  readonly onRun: () => void;
  readonly children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onRun}
      className={`flex size-8 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40 [&_svg]:size-4 ${active ? "bg-muted text-foreground" : ""}`}
    >
      {children}
    </button>
  );
}

function ToolbarActionButton({
  action,
  className,
}: {
  readonly action: SelectionToolbarAction;
  readonly className: string;
}) {
  return (
    <button
      type="button"
      data-action={action.dataAction}
      aria-label={action.ariaLabel ?? action.label}
      title={action.title ?? action.label}
      onMouseDown={(event) => {
        event.preventDefault();
        action.onMouseDown?.(event);
      }}
      onClick={action.onClick}
      className={className}
    >
      {action.icon ?? <MessageSquare aria-hidden="true" />}
      <span>{action.label}</span>
    </button>
  );
}

/**
 * Shared PaperPopover selection toolbar reused across PageEditor, Channel
 * LiveBlockEditor (edit mode), and Channel read-only passage selections.
 * Renders inline formatting controls when `formatting` is supplied, plus the
 * unified lightweight Comment / Discuss trigger.
 */
export function SelectionToolbarPopover({
  testId,
  formatting,
  primaryAction,
  secondaryAction,
  mobileQuote,
  onDismissMobile,
  onGuardDismissMouseDown,
}: {
  readonly testId?: string;
  readonly formatting?: SelectionToolbarFormatting | null;
  readonly primaryAction?: SelectionToolbarAction | null;
  readonly secondaryAction?: SelectionToolbarAction | null;
  /** When set, renders a compact mobile-dock pill with the quoted excerpt and dismiss button. */
  readonly mobileQuote?: string | null;
  readonly onDismissMobile?: () => void;
  readonly onGuardDismissMouseDown?: (event: ReactMouseEvent<HTMLButtonElement>) => void;
}) {
  const zh = useReaderLocale() === "zh";
  const showFormatting = Boolean(formatting);
  const showPrimary = Boolean(primaryAction);
  const showSecondary = Boolean(secondaryAction);
  if (!showFormatting && !showPrimary && !showSecondary) return null;

  if (mobileQuote !== undefined && mobileQuote !== null) {
    return (
      <PaperPopover
        role="toolbar"
        aria-label="Selection"
        data-testid={testId}
        className="flex max-w-[calc(100vw-2rem)] items-center gap-1.5 rounded-full py-1 pr-1.5 pl-3 text-xs text-foreground"
      >
        <span className="max-w-[11rem] truncate text-muted-foreground">“{mobileQuote}”</span>
        {secondaryAction && (
          <ToolbarActionButton
            action={secondaryAction}
            className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-border/80 bg-background/80 px-2.5 text-xs font-medium text-foreground transition active:opacity-85 [&_svg]:size-3.5"
          />
        )}
        {primaryAction && (
          <ToolbarActionButton
            action={primaryAction}
            className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-foreground px-3 text-xs font-medium text-background transition active:opacity-85 [&_svg]:size-3.5"
          />
        )}
        {onDismissMobile && (
          <button
            type="button"
            aria-label={zh ? "关闭评论提示" : "Dismiss comment bar"}
            onMouseDown={(event) => {
              event.preventDefault();
              onGuardDismissMouseDown?.(event);
            }}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onDismissMobile();
            }}
            className={actionClass({ variant: "quiet", size: "icon" }, "size-7 cursor-pointer rounded-full")}
          >
            <X aria-hidden="true" className="size-3.5" />
          </button>
        )}
      </PaperPopover>
    );
  }

  return (
    <PaperPopover
      role="toolbar"
      aria-label="Selection"
      data-testid={testId}
      className="flex items-center"
    >
      {formatting && (
        <>
          {(
            [
              ["strong", "Bold", <Bold key="b" />],
              ["em", "Italic", <Italic key="i" />],
              ["code", "Code", <Code2 key="c" />],
            ] as const
          ).map(([mark, label, icon]) => (
            <SelectionFormatButton
              key={mark}
              label={label}
              active={formatting.marks[mark]}
              onRun={() => formatting.onToggleMark(mark)}
            >
              {icon}
            </SelectionFormatButton>
          ))}
          <SelectionFormatButton
            label="Link"
            active={Boolean(formatting.link)}
            onRun={formatting.onOpenLink}
          >
            <Link2 />
          </SelectionFormatButton>
          <SelectionFormatButton
            label="Strikethrough"
            active={formatting.marks.strike}
            onRun={() => formatting.onToggleMark("strike")}
          >
            <Strikethrough />
          </SelectionFormatButton>
          {(showPrimary || showSecondary) && (
            <span
              aria-hidden="true"
              className="app-paper-popover-divider w-px self-stretch bg-[color-mix(in_oklch,var(--foreground)_12%,transparent)]"
            />
          )}
        </>
      )}
      {secondaryAction && (
        <ToolbarActionButton
          action={secondaryAction}
          className="flex h-8 cursor-pointer items-center gap-1.5 px-2.5 text-sm text-foreground transition-colors hover:bg-muted/70 [&_svg]:size-4"
        />
      )}
      {showSecondary && showPrimary && (
        <span
          aria-hidden="true"
          className="app-paper-popover-divider w-px self-stretch bg-[color-mix(in_oklch,var(--foreground)_12%,transparent)]"
        />
      )}
      {primaryAction && (
        <ToolbarActionButton
          action={primaryAction}
          className="flex h-8 cursor-pointer items-center gap-1.5 px-3 text-sm text-foreground transition-colors hover:bg-muted/70 [&_svg]:size-4"
        />
      )}
    </PaperPopover>
  );
}
