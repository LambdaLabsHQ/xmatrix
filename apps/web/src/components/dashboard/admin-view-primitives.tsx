"use client";

import { useCallback, useState, type ReactNode } from "react";

import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";

export type InlineStatus = {
  type: "success" | "error";
  message: string;
};

/** Declarative labeled field wrapper used across Settings and Team forms. */
export function LabeledField({ label, className, children }: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("grid gap-1.5 text-[13px] font-semibold", className)}>
      <span>{label}</span>
      {children}
    </label>
  );
}

/** Inline status/error feedback text for form & row mutations. */
export function InlineStatusText({ status, className }: {
  status?: InlineStatus | string | null;
  className?: string;
}) {
  if (!status) return null;
  const isError = typeof status === "string" || status.type === "error";
  const message = typeof status === "string" ? status : status.message;
  if (!message) return null;
  return (
    <p className={cn("text-xs font-medium", isError ? "text-destructive" : "text-foreground", className)}>
      {message}
    </p>
  );
}

export interface RankedBarItem {
  readonly key: string;
  readonly label: string;
  readonly share: number;
  readonly primary: string;
  readonly secondary: string;
}

/** Shared horizontal proportional bar list (activation funnel, storage by category). */
export function RankedBarList({
  items, ordered = false, labelWidthClass, primaryWidthClass, secondaryWidthClass,
  barHeightClass = "h-1.5 rounded-full", barFillClass = "rounded-full",
  primaryClassName = "font-semibold", spacingClass = "space-y-2.5",
}: {
  items: readonly RankedBarItem[];
  ordered?: boolean;
  labelWidthClass: string;
  primaryWidthClass: string;
  secondaryWidthClass: string;
  barHeightClass?: string;
  barFillClass?: string;
  primaryClassName?: string;
  spacingClass?: string;
}) {
  const List = ordered ? "ol" : "ul";
  return (
    <List className={spacingClass}>
      {items.map((item) => (
        <li key={item.key} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1 sm:flex">
          <span className={cn("min-w-0 truncate text-xs text-muted-foreground sm:shrink-0", labelWidthClass)}>
            {item.label}
          </span>
          <span className={cn("col-span-3 row-start-2 overflow-hidden bg-muted sm:flex-1", barHeightClass)}>
            <span
              className={cn("block h-full bg-chart-1", barFillClass)}
              style={{ width: `${item.share > 0 ? Math.max(item.share * 100, 1) : 0}%` }}
            />
          </span>
          <span className={cn("shrink-0 text-right text-xs tabular-nums", primaryClassName, primaryWidthClass)}>
            {item.primary}
          </span>
          <span className={cn("shrink-0 text-right text-xs tabular-nums text-muted-foreground", secondaryWidthClass)}>
            {item.secondary}
          </span>
        </li>
      ))}
    </List>
  );
}

/** Tracks an in-flight keyed mutation along with per-scope status feedback. */
export function useKeyedAsyncAction<TScope extends string = string>() {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [statusByScope, setStatusByScope] = useState<Record<string, InlineStatus>>({});

  const setStatus = useCallback((scope: TScope, status: InlineStatus | null) => {
    setStatusByScope((current) => {
      if (!status) {
        if (!(scope in current)) return current;
        const next = { ...current };
        delete next[scope];
        return next;
      }
      return { ...current, [scope]: status };
    });
  }, []);

  const run = useCallback(async <T,>(
    key: string,
    scope: TScope,
    task: () => Promise<T>,
    options: {
      fallbackError: Parameters<typeof userErrorMessage>[1];
      successMessage?: string | ((result: T) => InlineStatus | null);
    },
  ): Promise<T | undefined> => {
    if (busyKey) return undefined;
    setBusyKey(key);
    setStatus(scope, null);
    try {
      const result = await task();
      if (typeof options.successMessage === "function") {
        setStatus(scope, options.successMessage(result));
      } else if (options.successMessage) {
        setStatus(scope, { type: "success", message: options.successMessage });
      }
      return result;
    } catch (error) {
      setStatus(scope, { type: "error", message: userErrorMessage(error, options.fallbackError) ?? "" });
      return undefined;
    } finally {
      setBusyKey(null);
    }
  }, [busyKey, setStatus]);

  return { busyKey, statusByScope, setStatus, run };
}
