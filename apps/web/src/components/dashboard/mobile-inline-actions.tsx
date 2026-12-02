"use client";

import { useState, type ComponentType, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export type MobileInlineAction = {
  key: string;
  icon: ComponentType<{ className?: string }>;
  label: string;
  primary?: boolean;
  destructive?: boolean;
  pressed?: boolean;
  /** Ask in place: the first tap turns the option into "Confirm", the second selects it. */
  confirm?: boolean;
  onSelect: () => void;
};

/**
 * A phone's actions for one item, as a row of side-by-side options that opens
 * directly under the item that was tapped. The item stays in view and in
 * place, so what the actions act on is never in doubt, and nothing covers the
 * rest of the list the way a sheet does.
 */
export function MobileInlineActions({
  label,
  actions,
  className,
  children,
}: {
  label: string;
  actions: MobileInlineAction[];
  className?: string;
  /** Rendered above the options, e.g. a quick-reaction row. */
  children?: ReactNode;
}) {
  const [armedKey, setArmedKey] = useState<string | null>(null);
  return (
    <div
      role="toolbar"
      aria-label={label}
      data-mobile-inline-actions="true"
      className={cn(
        "app-mobile-inline-actions max-md:mt-1.5 max-md:overflow-hidden max-md:rounded-xl max-md:border max-md:border-border max-md:bg-background max-md:animate-[xmatrix-mobile-inline-actions-in_160ms_cubic-bezier(0.22,1,0.36,1)_both]",
        className,
      )}
    >
      {children}
      <div
        className={cn(
          "app-mobile-inline-actions-row",
          actions.length > 6
            ? "max-md:grid max-md:grid-cols-4 max-md:[&>.app-mobile-inline-action:nth-child(n+5)]:border-t max-md:[&>.app-mobile-inline-action:nth-child(n+5)]:border-border max-md:[&>.app-mobile-inline-action:nth-child(4n+1)]:border-l-0"
            : "max-md:flex max-md:w-full max-md:flex-nowrap",
        )}
      >
        {actions.map(({ key, icon: Icon, label: actionLabel, primary, destructive, pressed, confirm, onSelect }) => {
          const armed = armedKey === key;
          return (
            <button
              key={key}
              type="button"
              aria-label={armed ? `Confirm ${actionLabel.toLowerCase()}` : undefined}
              aria-pressed={pressed}
              data-primary={primary || undefined}
              data-destructive={destructive || undefined}
              data-armed={armed || undefined}
              className={cn(
                "app-mobile-inline-action max-md:flex max-md:min-h-[3.25rem] max-md:min-w-0 max-md:flex-1 max-md:flex-col max-md:items-center max-md:justify-center max-md:gap-1 max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:px-1 max-md:py-1.5 max-md:text-[0.625rem] max-md:leading-[1.1] max-md:font-semibold max-md:whitespace-nowrap max-md:text-foreground max-md:shadow-none max-md:[&+.app-mobile-inline-action]:border-l max-md:[&+.app-mobile-inline-action]:border-border max-md:active:bg-muted max-md:aria-pressed:bg-muted max-md:data-[destructive]:text-destructive max-md:data-[armed]:bg-[color-mix(in_oklch,var(--destructive)_12%,transparent)] max-md:data-[armed]:text-destructive",
                actions.length <= 6 && primary && "max-md:flex-[1.28_1_0%]",
                primary && "!bg-[color-mix(in_oklch,oklch(0.42_0.11_66)_7%,transparent)] !font-bold !text-[oklch(0.42_0.11_66)]",
              )}
              onClick={() => {
                if (confirm && !armed) {
                  setArmedKey(key);
                  return;
                }
                setArmedKey(null);
                onSelect();
              }}
            >
              <Icon className="size-[1.0625rem] shrink-0" />
              <span>{armed ? "Confirm" : actionLabel}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
