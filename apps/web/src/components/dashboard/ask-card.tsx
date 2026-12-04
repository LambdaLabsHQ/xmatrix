import type { CSSProperties, ReactNode } from "react";
import type { ClientDefectAction } from "@xmatrix/protocol";
import { PanelRightOpen } from "lucide-react";

import { actionClass } from "@/components/ui/action-tone";
import { ErrorNotice } from "@/components/ui/error-notice";
import { statusChipClass, type StatusTone } from "@/components/ui/status-tone";

export type AskCardVisualState = "open" | "evaluating" | "settled";

/**
 * A live-document Redex Block: something an Agent, program, or person asks
 * another participant to resolve (a decision, choice, multi-select, secret,
 * or read grant).
 *
 * Visually distinct from a chat bubble: it sits directly on the document paper
 * with a crisp left state rail (brass while waiting on a person, the active
 * Agent's solid cursor color while an AI evaluates it, and a calm neutral
 * hairline once crystallized into its final normal form).
 */
export function AskCard({
  who,
  kind,
  header,
  icon,
  open,
  visualState,
  accentColor,
  liveStatus,
  question,
  questionTone = "headline",
  detail,
  status,
  aside,
  children,
}: {
  /** The Agent, program, or harness asking. */
  who: string;
  /** What the ask is about, in a word or two. */
  kind?: string;
  /** Optional short category badge (like Claude Code's `header`, e.g. "方向确认"). */
  header?: string;
  icon: ReactNode;
  /** Whether it still waits on the reader's answer. */
  open: boolean;
  /** Optional refined tri-state (`open` | `evaluating` | `settled`). Defaults from `open`. */
  visualState?: AskCardVisualState;
  /** Optional solid cursor color applied to the left rail while an AI evaluates the card. */
  accentColor?: string;
  /** Optional live AI cursor pill rendered on the card's header strip. */
  liveStatus?: ReactNode;
  question: ReactNode;
  /** Visual weight of the prompt: bold headline for short questions, calm body copy for long routine/task prompts. */
  questionTone?: "headline" | "body";
  detail?: ReactNode;
  /** Where it stands when that is not "waiting on you": who decides, or how it ended. */
  status?: { tone: StatusTone; label: string } | false | null;
  /** A quiet way out of the ask (Delegate / Decline), at the end of the metadata line. */
  aside?: ReactNode;
  children?: ReactNode;
}) {
  const cardState: AskCardVisualState = visualState ?? (open ? "open" : "settled");
  const railStyle: CSSProperties | undefined = accentColor || cardState === "evaluating"
    ? ({
        ...(accentColor ? { "--app-ask-rail": accentColor } : {}),
        ...(cardState === "evaluating" ? { "--app-ask-ink": accentColor ?? "var(--m-ink-attention, var(--accent))" } : {}),
      } as CSSProperties)
    : undefined;
  return (
    <section
      className="app-paper-card app-ask-card mt-1.5 w-full min-w-0 max-w-2xl"
      data-ask-card={cardState}
      style={railStyle}
    >
      <div className="flex min-w-0 items-start gap-2">
        <div className="min-w-0 flex-1">
          {header ? (
            <span className="mb-1.5 inline-flex items-center rounded bg-foreground/[0.07] px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-[var(--app-ask-ink)]">
              {header}
            </span>
          ) : null}
          <h3
            className={questionTone === "body"
              ? "text-[14px] font-medium leading-[1.6] text-foreground [overflow-wrap:anywhere]"
              : "text-[16.5px] font-extrabold leading-snug tracking-tight [overflow-wrap:anywhere]"}
          >
            {question}
          </h3>
        </div>
        {liveStatus ? <div className="shrink-0 pt-0.5">{liveStatus}</div> : null}
      </div>
      <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-2">
        <span className="app-ask-card-kicker flex min-w-0 items-center gap-1.5 text-xs font-extrabold">
          <span className="shrink-0" aria-hidden="true">{icon}</span>
          <span className="min-w-0 truncate">{[`${who} asks`, kind].filter(Boolean).join(" · ")}</span>
        </span>
        {status ? (
          <span
            className={statusChipClass(status.tone, "max-w-full min-w-0 shrink overflow-hidden")}
            title={status.label}
          >
            <span className="min-w-0 truncate">{status.label}</span>
          </span>
        ) : null}
        {aside ? <span className="-my-1 ml-auto shrink-0">{aside}</span> : null}
      </div>
      {detail ? <div className="mt-1 text-[13px] leading-[1.45] text-muted-foreground">{detail}</div> : null}
      {children}
    </section>
  );
}

/** Why a card could not act on an answer, or could not load what it asks. */
export function AskError({ error, loadError, action, onRetry }: {
  error: string | null;
  loadError: unknown;
  action: ClientDefectAction;
  onRetry: () => void;
}) {
  const className = "mt-2 text-xs text-destructive";
  return error ? <div role="alert" className={className}>{error}</div>
    : <ErrorNotice error={loadError} action={action} className={className} onRetry={onRetry} />;
}

/**
 * Shown in place of interactive approval / decision controls when a conversation
 * is rendered inside an untrusted web page's inline popover card: clicking opens
 * this tab's Chrome side panel directly to the card so decisions never happen in
 * a page-hosted overlay.
 */
export function HandleInSidePanelButton({ onClick, className }: {
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      data-handle-in-side-panel="true"
      onClick={onClick}
      className={actionClass({ variant: "primary", size: "sm" }, className)}
    >
      <PanelRightOpen className="size-3.5" />
      Handle in side panel
    </button>
  );
}
