"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Check, ChevronRight, Copy, X } from "lucide-react";

export const ProblemHistoryContext = createContext<{ badge: ReactNode; history: ReactNode } | null>(null);
export const ProblemDismissContext = createContext<{
  onDismiss: () => void;
  pending: boolean;
  label: string;
} | null>(null);

export type ProblemCardTone = "alert" | "attention";

export type ProblemNoticeContextProps = {
  spaceId: string | null;
  token: string | null;
  userId: string;
  actions?: ReactNode;
  footerAction?: ReactNode;
};

const SURFACE_BY_TONE: Record<ProblemCardTone, string> = {
  alert:
    "[--app-problem-ink:var(--m-ink-alert,var(--destructive))] bg-[color-mix(in_oklch,var(--m-ink-alert,var(--destructive))_5%,var(--app-panel-paper,oklch(0.976_0.005_85)))]",
  attention:
    "[--app-problem-ink:var(--m-ink-attention,oklch(0.42_0.11_66))] bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_11%,var(--app-panel-paper,oklch(0.976_0.005_85)))]",
};

/**
 * Something went wrong or stalled and the reader needs to know without a
 * wall of chrome breaking the live document. Drawn as a compact flat rounded
 * warm-paper slip (aligned with AskCard and PullRequestSlip): no left rail,
 * no border, no drop shadow. Its first line says what happened in the reader's
 * words; codes and raw diagnostics fold into Details.
 */
export function ProblemCard({
  icon,
  title,
  badge,
  tone = "alert",
  explanation,
  stepsLabel,
  steps,
  collapseSteps = false,
  status,
  actions,
  detailsLabel,
  details,
  footerAction,
}: {
  icon: ReactNode;
  /** What happened, as the reader would say it: "mac-mini is offline". */
  title: ReactNode;
  /** Optional quiet trailing badge on the headline (e.g. merged repeat count). */
  badge?: ReactNode;
  /** Visual warmth: "alert" for hard failures, "attention" for live/waiting warnings. */
  tone?: ProblemCardTone;
  /** Why it matters here: what did not happen because of it. */
  explanation?: ReactNode;
  stepsLabel?: string;
  /** What fixes it, in order. Empty when the reader cannot fix it. */
  steps?: readonly ReactNode[];
  /** Fold guidance steps inside Details to keep transient status slips compact. */
  collapseSteps?: boolean;
  /** Where it stands right now, when that can change while the card is open. */
  status?: { resolved: boolean; label: ReactNode };
  actions?: ReactNode;
  detailsLabel: string;
  details?: ReactNode;
  /** Low-emphasis escape hatch aligned on the Details row (e.g. reporting an upstream failure). */
  footerAction?: ReactNode;
}) {
  const repeats = useContext(ProblemHistoryContext);
  const dismiss = useContext(ProblemDismissContext);
  const [expanded, setExpanded] = useState(false);
  const hasSteps = Boolean(steps?.length);
  const inlineSteps = hasSteps && !collapseSteps;
  const foldedSteps = hasSteps && collapseSteps;
  const hasDisclosure = Boolean(details || foldedSteps || repeats);
  return (
    <section
      className={`app-paper-card app-problem-card relative ${SURFACE_BY_TONE[tone]} data-[problem-card=resolved]:[--app-problem-ink:var(--m-ink-settled,var(--muted-foreground))] data-[problem-card=resolved]:bg-[color-mix(in_oklch,var(--foreground)_3%,var(--app-panel-paper,oklch(0.976_0.005_85)))] mt-1 w-full max-w-2xl rounded-[10px] px-3.5 py-2.5 transition-[background-color] duration-300 ease-out`}
      data-problem-card={status?.resolved ? "resolved" : "open"}
      data-problem-tone={tone}
      role="group"
      aria-label={typeof title === "string" ? title : undefined}
    >
      <div className="flex items-start gap-2 text-[14px] font-semibold leading-[1.4] tracking-[-0.005em] [overflow-wrap:anywhere]">
        <span className="app-problem-card-icon mt-[2.5px] shrink-0 text-[var(--app-problem-ink)] [&>svg]:size-[15px]" aria-hidden="true">
          {icon}
        </span>
        <h3 className="min-w-0 flex-1">{title}</h3>
        {badge || repeats || dismiss ? (
          <span className="ml-auto flex shrink-0 items-center gap-1 self-center">
            {badge ?? repeats?.badge}
            {dismiss ? (
              <button
                type="button"
                data-testid="problem-card-dismiss"
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground disabled:pointer-events-none disabled:opacity-45"
                aria-label={dismiss.label}
                title={dismiss.label}
                disabled={dismiss.pending}
                onClick={(event) => {
                  event.stopPropagation();
                  dismiss.onDismiss();
                }}
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </span>
        ) : null}
      </div>
      <div className="pl-[23px]">
        {explanation ? <p className="mt-0.5 text-[13px] leading-[1.5] text-muted-foreground">{explanation}</p> : null}
        {inlineSteps && steps!.length === 1 ? (
          <p className="mt-1.5 text-[13px] leading-[1.45] text-foreground/90">
            {stepsLabel ? (
              <>
                <span className="font-semibold text-muted-foreground">{stepsLabel}</span>
                <span aria-hidden="true" className="mx-1.5 text-muted-foreground/60">·</span>
              </>
            ) : null}
            <span>{steps![0]}</span>
          </p>
        ) : inlineSteps ? (
          <div className="mt-1.5">
            {stepsLabel ? <p className="text-[11.5px] font-semibold text-muted-foreground">{stepsLabel}</p> : null}
            <ol className="mt-0.5 list-decimal space-y-0.5 pl-4 text-[13px] leading-[1.45] text-foreground/90">
              {steps!.map((step, index) => <li key={index}>{step}</li>)}
            </ol>
          </div>
        ) : null}
        {status ? (
          <p
            role="status"
            className="app-problem-card-status group/status mt-1.5 flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--app-problem-ink)] data-[resolved=true]:text-foreground"
            data-resolved={status.resolved ? "true" : "false"}
          >
            <span className="app-problem-card-dot size-1.5 shrink-0 rounded-full bg-[var(--app-problem-ink)] group-data-[resolved=true]/status:bg-foreground" aria-hidden="true" />
            {status.label}
          </p>
        ) : null}
        {actions ? <div className="mt-2 flex flex-wrap items-center gap-2">{actions}</div> : null}
        {hasDisclosure || footerAction ? (
          <div className="mt-1.5 flex flex-wrap items-start justify-between gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
            {hasDisclosure ? (
              <details className="min-w-0 flex-1" onToggle={event => setExpanded(event.currentTarget.open)}>
                <summary className="cursor-pointer select-none font-medium hover:text-foreground">{detailsLabel}</summary>
                <div className="mt-1.5 space-y-1.5 [overflow-wrap:anywhere]">
                  {foldedSteps ? (
                    <div>
                      {stepsLabel ? <p className="text-[11.5px] font-semibold text-muted-foreground">{stepsLabel}</p> : null}
                      <ol className="mt-0.5 list-decimal space-y-0.5 pl-4 text-[12.5px] leading-[1.45] text-foreground/85">
                        {steps!.map((step, index) => <li key={index}>{step}</li>)}
                      </ol>
                    </div>
                  ) : null}
                  {details}
                  {expanded && repeats?.history}
                </div>
              </details>
            ) : null}
            {footerAction ? <div className="shrink-0">{footerAction}</div> : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** Quiet single-line expandable trajectory fold for a settled problem slip. */
export function ProblemSettledFold({
  icon,
  summary,
  foldAttr,
  children,
}: {
  icon: ReactNode;
  summary: ReactNode;
  foldAttr: "stalled" | "handoff";
  children: ReactNode;
}) {
  const dismiss = useContext(ProblemDismissContext);
  const dataProps = foldAttr === "stalled"
    ? { "data-stalled-fold": "settled" }
    : { "data-handoff-fold": "settled" };
  return (
    <details
      className="group/problem-fold mt-0.5 w-full max-w-2xl text-[13px] text-muted-foreground"
      {...dataProps}
    >
      <summary className="-ml-1.5 inline-flex max-w-full cursor-pointer list-none items-center gap-1.5 rounded-[7px] px-1.5 py-1 text-[12.5px] leading-[1.4] text-muted-foreground transition-colors hover:bg-foreground/[0.04] hover:text-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRight
          aria-hidden="true"
          className="size-3.5 shrink-0 transition-transform group-open/problem-fold:rotate-90"
        />
        {icon}
        <span className="min-w-0 truncate">{summary}</span>
        {dismiss ? (
          <button
            type="button"
            data-testid="problem-card-dismiss"
            className="ml-1 inline-flex size-5 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground disabled:pointer-events-none disabled:opacity-45"
            aria-label={dismiss.label}
            title={dismiss.label}
            disabled={dismiss.pending}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              dismiss.onDismiss();
            }}
          >
            <X className="size-3" aria-hidden="true" />
          </button>
        ) : null}
      </summary>
      <div className="mt-1">{children}</div>
    </details>
  );
}

/** A command the reader runs elsewhere, with a copy button beside it. */
export function ProblemCommand({ command, copyLabel, copiedLabel }: { command: string; copyLabel: string; copiedLabel: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex max-w-full items-center gap-1 align-middle">
      <code className="app-problem-card-command min-w-0 truncate rounded-[5px] bg-[color-mix(in_oklch,var(--foreground)_7%,transparent)] px-1.5 py-0.5 font-mono text-[12.5px]">{command}</code>
      <button type="button" className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
        aria-label={copied ? copiedLabel : copyLabel} title={copied ? copiedLabel : copyLabel}
        onClick={() => void navigator.clipboard?.writeText(command).then(() => setCopied(true), () => undefined)}>
        {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
      </button>
    </span>
  );
}
