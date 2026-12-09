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
  /** Optional solid cursor color applied to the kicker ink while an AI evaluates the card. */
  accentColor?: string;
  /** Optional live status strip rendered below the card body so it never squeezes the headline. */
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
  const accentStyle: CSSProperties | undefined = cardState === "evaluating"
    ? ({ "--app-ask-ink": accentColor ?? "var(--m-ink-attention, var(--accent))" } as CSSProperties)
    : undefined;
  return (
    <section
      className="app-paper-card app-ask-card mt-1.5 w-full min-w-0 transition-[background-color,box-shadow] duration-200"
      data-ask-card={cardState}
      style={accentStyle}
    >
      {header ? (
        <div className="mb-1">
          <span className="inline-flex items-center rounded-[4px] bg-[color-mix(in_oklch,var(--app-ask-ink)_9%,transparent)] px-1.5 py-[1px] text-[11px] font-semibold tracking-[0.01em] text-[var(--app-ask-ink)]">
            {header}
          </span>
        </div>
      ) : null}
      <h3
        className={questionTone === "body"
          ? "text-[14px] font-medium leading-[1.6] text-foreground [overflow-wrap:anywhere]"
          : "text-[15.5px] font-[650] leading-[1.45] tracking-[-0.01em] text-foreground [overflow-wrap:anywhere]"}
      >
        {question}
      </h3>
      <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="app-ask-card-kicker flex min-w-0 items-center gap-1.5 text-[12px] font-semibold">
          <span className="shrink-0 opacity-85" aria-hidden="true">{icon}</span>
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
        {aside ? <span className="-my-0.5 ml-auto shrink-0">{aside}</span> : null}
      </div>
      {detail ? <div className="mt-1.5 text-[12.5px] leading-[1.5] text-[var(--app-panel-ink-muted,var(--muted-foreground))]">{detail}</div> : null}
      {children}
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
