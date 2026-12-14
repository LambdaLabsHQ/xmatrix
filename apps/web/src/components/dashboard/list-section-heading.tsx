"use client";

import type { ComponentType, ReactNode, SVGProps } from "react";
import { Clock } from "lucide-react";

import { tagClass } from "./status-tag";

/** A section's ink: brass for what waits on the reader, blue for the list's own main set, plain for the rest. */
export type ListSectionTone = "attention" | "primary" | "plain" | "agent" | "human" | "app";
export type ListSectionMark = { icon: ComponentType<Pick<SVGProps<SVGSVGElement>, "className">>; tone: ListSectionTone };

/** The conversation list's own section, and what its skeleton stands under. */
export const RECENT_SECTION: { label: string; mark: ListSectionMark } = { label: "Recent", mark: { icon: Clock, tone: "plain" } };

/**
 * A list's section: its name over its rows, starting where the rows' content
 * does, with one action at its end. The name is a paper label in the
 * section's tone, with its icon before it and its count inside it.
 */
export function ListSectionHeading({ label, count, action, trailing, mark }: {
  label: string;
  count?: number;
  /** `expanded` says the action folds the section's rows, and whether they show now. */
  action?: { label: string; onClick: () => void; expanded?: boolean };
  /** Optional inline control group aligned to the end of the heading (e.g., view toggle). */
  trailing?: ReactNode;
  mark?: ListSectionMark;
}) {
  return (
    <div className="app-list-section-heading min-h-[36px] pb-[7px] [&_h2]:m-0 [&_h2]:[font:inherit] flex min-w-0 items-end gap-1.5 pl-[var(--app-list-row-start)] pr-[var(--app-list-row-end)] text-xs font-bold text-[var(--app-panel-ink-muted,var(--muted-foreground))]">
      <ListSectionLabel as="h2" label={label} count={count} mark={mark} />
      {action && (
        <button type="button" className="app-list-section-action ml-auto pl-2 font-medium hover:text-foreground"
          aria-expanded={action.expanded} onClick={action.onClick}>
          {action.label}
        </button>
      )}
      {!action && trailing && (
        <div className="ml-auto flex shrink-0 items-center pl-2">
          {trailing}
        </div>
      )}
    </div>
  );
}

/** A section's name as a paper label in its tone: icon, name, then its count. */
export function ListSectionLabel({ as: Element = "span", label, count, mark }: {
  as?: "h2" | "span";
  label: string;
  count?: number;
  mark?: ListSectionMark;
}) {
  const Icon = mark?.icon;
  return (
    <Element className={tagClass("app-list-section-label [--app-list-section-ink:var(--m-ink-settled,var(--muted-foreground))] data-[tone=attention]:[--app-list-section-ink:var(--m-ink-attention,var(--accent))] data-[tone=primary]:[--app-list-section-ink:oklch(45%_0.11_255)] data-[tone=agent]:[--app-list-section-ink:oklch(45%_0.11_305)] data-[tone=human]:[--app-list-section-ink:oklch(45%_0.11_155)] data-[tone=app]:[--app-list-section-ink:oklch(45%_0.11_205)] min-w-0")} data-tone={mark?.tone ?? "plain"}>
      {Icon && <Icon className="size-3 shrink-0" />}
      <span className="min-w-0 truncate">{label}</span>
      {count !== undefined && <span className="tabular-nums">{count}</span>}
    </Element>
  );
}
