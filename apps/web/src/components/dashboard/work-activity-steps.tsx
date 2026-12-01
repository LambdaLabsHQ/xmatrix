"use client";

import { cn } from "@/lib/utils";
import { formatMessageDateTime, formatMessageTimestamp } from "./channel-history";
import { summarizeWorkSteps, WORK_FOLD_LIST_CLASS, WORK_FOLD_SUMMARY_CLASS } from "./work-activity-summary";

export interface WorkStepItem {
  tool: string;
  detail?: string;
  /** ISO-8601 timestamp or epoch milliseconds. */
  at: string | number;
}

/**
 * Expanded trail for an Agent's stretch of work: a grouped summary when more
 * than one tool ran (`Read ×4 · Bash ×2`), followed by each step oldest-first
 * with its timestamp. While the stretch is still running, the active tool or
 * trailing phase (`Thinking…`) carries the live shimmer class.
 */
export function WorkStepList({
  steps,
  activeStepIndex = -1,
  liveTail,
  liveClassName,
}: {
  steps: readonly WorkStepItem[];
  activeStepIndex?: number;
  liveTail?: string;
  liveClassName?: string;
}) {
  if (steps.length === 0 && !liveTail) return null;
  const summary = steps.length >= 2 ? summarizeWorkSteps(steps) : "";
  return (
    <>
      {summary && <p className={WORK_FOLD_SUMMARY_CLASS} data-work-summary={summary}>{summary}</p>}
      <ol className={WORK_FOLD_LIST_CLASS}>
        {steps.map((step, index) => {
          const iso = typeof step.at === "number" ? new Date(step.at).toISOString() : step.at;
          const active = index === activeStepIndex;
          return (
            <li key={`${index}:${step.at}`} className="flex min-w-0 items-baseline gap-2">
              <time dateTime={iso} title={formatMessageDateTime(iso)} className="shrink-0 text-[11px] tabular-nums">
                {formatMessageTimestamp(iso)}
              </time>
              <span className="min-w-0 truncate" title={step.detail ? `${step.tool} · ${step.detail}` : step.tool}>
                <span className={cn("app-work-fold-tool font-mono text-[11.5px]", active && liveClassName ? liveClassName : "text-foreground/80")}>
                  {step.tool}
                </span>
                {step.detail && <> {step.detail}</>}
              </span>
            </li>
          );
        })}
        {liveTail && (
          <li className="flex min-w-0 items-baseline gap-2">
            <span className={cn("text-[11.5px]", liveClassName)}>{liveTail}…</span>
          </li>
        )}
      </ol>
    </>
  );
}
