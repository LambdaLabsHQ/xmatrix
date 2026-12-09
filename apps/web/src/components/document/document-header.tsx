"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Check, Loader2, Pencil } from "lucide-react";
import { CHANNEL_HEADER_BAR_CLASS_NAME } from "@/components/dashboard/row-frames";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { isImeKeyDown } from "@/lib/ime-keydown";
import { cn } from "@/lib/utils";

export interface DocumentHeaderFrameProps {
  readonly as?: "header" | "div";
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly testId?: string;
  readonly left: ReactNode;
  readonly actions?: ReactNode;
  readonly actionsClassName?: string;
}

/**
 * Shared sticky document header chrome for both Memory (`PageHeader`) and
 * Flow (`ChannelHeader`): unified left title/breadcrumb slot + right actions slot.
 */
export function DocumentHeaderFrame({
  as = "header",
  className,
  style,
  testId,
  left,
  actions,
  actionsClassName,
}: DocumentHeaderFrameProps) {
  const Tag = as;
  return (
    <Tag
      className={className ?? CHANNEL_HEADER_BAR_CLASS_NAME}
      style={style}
      data-testid={testId}
    >
      {left}
      {actions ? (
        <div className={cn("ml-auto flex shrink-0 items-center justify-end gap-1", actionsClassName)}>
          {actions}
        </div>
      ) : null}
    </Tag>
  );
}

export interface DocumentInlineTitleProps {
  /** Key whose change cancels any open inline rename (e.g. `pageId` or `channelId`). */
  readonly resetKey: string;
  readonly value: string;
  readonly displayValue?: string;
  readonly canRename: boolean;
  readonly renaming?: boolean;
  readonly onRename?: (nextValue: string) => void;
  readonly inputAriaLabel: string;
  readonly saveLabel: string;
  readonly renameTitle: string;
  readonly renameAriaLabel: string;
  readonly titleTestId?: string;
  readonly leading?: ReactNode;
  readonly editingLeading?: ReactNode;
  readonly afterTitle?: ReactNode;
  readonly formClassName?: string;
  readonly inputClassName?: string;
  readonly saveButtonClassName?: string;
  readonly groupClassName?: string;
  readonly titleClassName?: string;
  readonly titleEditableClassName?: string;
  readonly renameButtonClassName?: string;
  readonly renameIconClassName?: string;
}

/**
 * Shared inline click-to-rename title control for Memory (`PageHeader`) and
 * Flow (`ChannelHeader`), with IME-safe Escape/Enter handling and hover Pencil affordance.
 */
export function DocumentInlineTitle({
  resetKey,
  value,
  displayValue,
  canRename,
  renaming = false,
  onRename,
  inputAriaLabel,
  saveLabel,
  renameTitle,
  renameAriaLabel,
  titleTestId,
  leading,
  editingLeading,
  afterTitle,
  formClassName = "flex min-w-0 max-w-md flex-1 items-center gap-1",
  inputClassName = "h-7 min-w-0 flex-1 rounded border border-border bg-background px-2 text-[15px] font-bold leading-none outline-none focus:border-primary",
  saveButtonClassName = "flex size-7 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50",
  groupClassName = "group flex min-w-0 items-center gap-1",
  titleClassName = "truncate text-[15px] font-bold leading-none text-foreground",
  titleEditableClassName = "cursor-text rounded-sm px-1 py-0.5 hover:bg-muted/60",
  renameButtonClassName = "flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100",
  renameIconClassName = "size-3.5",
}: DocumentInlineTitleProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setEditing(false);
  }, [resetKey]);

  useEffect(() => {
    if (!editing) setDraft(value);
  }, [editing, value]);

  const startRename = () => {
    if (!canRename || renaming) return;
    setDraft(value);
    setEditing(true);
  };

  const submitRename = () => {
    if (renaming) return;
    const trimmed = draft.trim();
    setEditing(false);
    if (!trimmed || trimmed === value.trim()) {
      setDraft(value);
      return;
    }
    onRename?.(trimmed);
  };

  if (editing) {
    return (
      <form
        className={formClassName}
        onSubmit={(event) => {
          event.preventDefault();
          submitRename();
        }}
      >
        {editingLeading}
        <input
          autoFocus
          aria-label={inputAriaLabel}
          value={draft}
          disabled={renaming}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={submitRename}
          onKeyDown={(event) => {
            if (isImeKeyDown(event.nativeEvent)) return;
            if (event.key === "Escape") {
              event.preventDefault();
              setEditing(false);
              setDraft(value);
            }
          }}
          className={inputClassName}
        />
        <button
          type="submit"
          title={saveLabel}
          aria-label={saveLabel}
          disabled={renaming || draft.trim().length === 0}
          className={saveButtonClassName}
        >
          {renaming ? <AnimatedIcon icon={Loader2} className="size-4 animate-spin" /> : <Check className="size-4" />}
        </button>
      </form>
    );
  }

  return (
    <div className={groupClassName}>
      {leading}
      <span
        data-testid={titleTestId}
        title={value}
        onClick={canRename ? startRename : undefined}
        className={cn(titleClassName, canRename && titleEditableClassName)}
      >
        {displayValue ?? value}
      </span>
      {afterTitle}
      {canRename && (
        <button
          type="button"
          title={renameTitle}
          aria-label={renameAriaLabel}
          onClick={startRename}
          disabled={renaming}
          className={renameButtonClassName}
        >
          {renaming
            ? <AnimatedIcon icon={Loader2} className={cn(renameIconClassName, "animate-spin")} />
            : <Pencil className={renameIconClassName} />}
        </button>
      )}
    </div>
  );
}
