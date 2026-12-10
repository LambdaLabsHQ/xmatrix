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
 * Pure paper slip laid directly on the document ground — one flat rounded tint
 * with no border, no shadow, and no left highlight arc. State is carried by the
 * paper tint, kicker ink, and (while an AI evaluates it) its live cursor pill.
 */
export function AskCard({
  who,
  kind,
  header,
  open,
  visualState,
  accentColor,
  liveStatus,
  question,
  questionTone = "headline",
  detail,
  footnote,
  status,
  aside,
  children,
}: {
  /** The Agent, program, or harness asking. */
  who: string;
  /** What the ask is about, in a word or two. */
  kind?: string;
  /** Optional short category label (like Claude Code's `header`, e.g. "方向确认"). */
  header?: string;
  /** Retained for caller compatibility; paper cards lead with typography without chrome icons. */
  icon?: ReactNode;
  /** Whether it still waits on the reader's answer. */
  open: boolean;
  /** Optional refined tri-state (`open` | `evaluating` | `settled`). Defaults from `open`. */
  visualState?: AskCardVisualState;
  /** Optional solid cursor color applied to the kicker ink while an AI evaluates the card. */
  accentColor?: string;
  /** Optional live status strip rendered below the card body so it never squeezes the headline. */
  liveStatus?: ReactNode;
  question: ReactNode;
  /** Visual weight of the prompt: calm semibold for short questions, body copy for long routine/task prompts. */
  questionTone?: "headline" | "body";
  detail?: ReactNode;
  /** Optional quiet note placed inline on the single bottom metadata footer (e.g. deadline). */
  footnote?: ReactNode;
  /** Where it stands when that is not "waiting on you": who decides, or how it ended. */
  status?: { tone: StatusTone; label: string } | false | null;
  /** A quiet way out of the ask (Delegate / Decline), at the end of the bottom metadata line. */
  aside?: ReactNode;
  children?: ReactNode;
}) {
  const cardState: AskCardVisualState = visualState ?? (open ? "open" : "settled");
  const accentStyle: CSSProperties | undefined = cardState === "evaluating"
    ? ({ "--app-ask-ink": accentColor ?? "var(--m-ink-attention, var(--accent))" } as CSSProperties)
    : undefined;
  return (
    <section
      className="app-paper-card app-ask-card mt-1.5 w-full min-w-0 transition-[background-color] duration-300 ease-out before:content-[''] before:pointer-events-none before:absolute before:top-[19px] before:-left-3 md:before:-left-3.5 before:size-[6px] before:rounded-full before:bg-[var(--m-ink-attention,oklch(0.42_0.11_66))] before:opacity-0 before:transition-opacity before:duration-300 before:ease-out"
      data-ask-card={cardState}
      style={accentStyle}
    >
      {header ? (
        <div className="mb-0.5 text-[11.5px] font-medium text-[var(--app-ask-ink)] opacity-85">
          {header}
        </div>
      ) : null}
      <h3
        className={questionTone === "body"
          ? "text-[14px] font-medium leading-[1.6] text-foreground [overflow-wrap:anywhere]"
          : "text-[15px] font-semibold leading-[1.5] text-foreground [overflow-wrap:anywhere]"}
      >
        {question}
      </h3>
      {detail ? <div className="mt-1 text-[13px] leading-[1.55] text-[var(--app-panel-ink-muted,var(--muted-foreground))]">{detail}</div> : null}
      {children}
      <div className="mt-2.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[12px] leading-[1.45]">
        <span className="app-ask-card-kicker min-w-0 truncate font-medium">
          {[`${who} asks`, kind].filter(Boolean).join(" · ")}
        </span>
        {footnote ? (
          <span className="min-w-0 text-[var(--app-panel-ink-faint,var(--muted-foreground))]">
            <span aria-hidden="true" className="mr-2 hidden opacity-55 sm:inline">·</span>
            {footnote}
          </span>
        ) : null}
        {status ? (
          <span
            className={statusChipClass(status.tone, "max-w-full min-w-0 shrink overflow-hidden")}
            title={status.label}
          >
            <span className="min-w-0 truncate">{status.label}</span>
          </span>
        ) : null}
        {aside ? <span className="ml-auto shrink-0">{aside}</span> : null}
      </div>
      {liveStatus ? <div className="mt-2.5 flex min-w-0 flex-wrap items-center gap-1.5">{liveStatus}</div> : null}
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
