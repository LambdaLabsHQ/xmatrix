"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  Activity,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  LoaderCircle,
  TriangleAlert,
  X,
} from "lucide-react";
import {
  detailsErrorCodeText,
  toDetailsErrorCode,
  type DetailsErrorCode,
  type OpaqueErrorCode,
  type PresentedRoutingDecision,
} from "@xmatrix/protocol";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { Face } from "./face";
import type {
  InvocationAction,
  InvocationInspectorEntry,
  InvocationJevSource,
} from "./invocation-inspector-context";
import {
  invocationStartupDuration,
  type InvocationStep,
  type InvocationView,
} from "./mention-invocation-state";
import {
  JevDecisionFiles,
  JevInputDisclosure,
  RoutingEvidenceDisclosures,
  RoutingSummaryCard,
  useJevDecisions,
} from "./summon-decision-records";

export const INVOCATION_DESC_CLASS =
  "app-invocation-description mt-1.5 mb-2.5 text-[12.5px] leading-[1.5] text-muted-foreground [overflow-wrap:anywhere]";
export const INVOCATION_CODE_CLASS =
  "app-invocation-code mt-1.5 mb-0 font-mono text-[11px] text-muted-foreground [overflow-wrap:anywhere]";

const TONE_VARS_CLASS =
  "[--invocation-color:var(--primary)] data-[tone=waiting]:[--invocation-color:oklch(0.66_0.13_78)] data-[tone=error]:[--invocation-color:var(--destructive)] data-[tone=success]:[--invocation-color:oklch(0.6_0.12_155)] data-[tone=neutral]:[--invocation-color:var(--muted-foreground)]";

const ACTION_PILL_CLASS =
  "inline-flex h-7 items-center gap-1 rounded-[7px] bg-foreground/[0.05] px-2 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.09] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring";

export function invocationStatusIcon(view: InvocationView) {
  return view.tone === "error"
    ? TriangleAlert
    : view.tone === "success"
      ? Check
      : view.animate
        ? LoaderCircle
        : view.tone === "waiting"
          ? Clock3
          : CircleHelp;
}

export function InvocationSteps({ steps, label }: { steps: InvocationStep[]; label: string }) {
  return (
    <ol className="app-invocation-steps my-3 list-none border-y border-border/70 py-2.5" aria-label={label}>
      {steps.map((step) => {
        const live = step.state === "current" && step.status;
        return (
          <li
            key={step.label}
            data-state={step.state}
            className="group/step relative grid grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-2 py-1 text-[12.5px] data-[state=current]:font-[650] data-[state=current]:text-[var(--invocation-color)]"
          >
            <span
              className="app-invocation-step-mark flex size-4 items-center justify-center rounded-full border border-border group-data-[state=done]/step:border-transparent group-data-[state=done]/step:bg-accent group-data-[state=current]/step:border-[var(--invocation-color)] group-data-[state=failed]/step:border-destructive group-data-[state=failed]/step:text-destructive [&>span]:size-1.5 [&>span]:rounded-full [&>span]:bg-[var(--invocation-color)]"
              aria-hidden="true"
            >
              {step.state === "done" ? (
                <Check size={11} />
              ) : step.state === "failed" ? (
                <X size={11} />
              ) : step.state === "current" ? (
                <span />
              ) : null}
            </span>
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {live || step.label}
              {step.note && (
                <span className="app-invocation-step-note font-normal text-muted-foreground"> · {step.note}</span>
              )}
            </span>
            <span className="app-invocation-step-time text-[11px] tabular-nums text-muted-foreground">
              {step.at ? (
                <time dateTime={step.at}>
                  {new Date(step.at).toLocaleTimeString(undefined, {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </time>
              ) : step.state === "current" ? (
                live ? "" : "Waiting"
              ) : step.state === "failed" ? (
                "Reported"
              ) : (
                ""
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Shared 3-layer invocation body rendered inside the Right Rail Inspector
 * (and in compact fallback popovers when no right rail exists).
 *
 * Layer 1: Status verdict + startup duration + concise Selected Routing summary.
 * Layer 2: Flat Startup Timeline + contextual recovery/notices.
 * Layer 3: Collapsed Candidates (1-line per machine), collapsed Routing choices,
 *          and collapsed Details (Jev input, 30d records, address, diagnostic IDs).
 */
export function InvocationDetailBody({
  view,
  jev,
  decision,
  lead,
  context,
  details,
  sourceAddress,
  errorCode,
  diagnosticId,
  invocationId,
  action,
  descriptionSlot,
}: {
  readonly view: InvocationView;
  readonly jev?: InvocationJevSource;
  readonly decision?: PresentedRoutingDecision;
  readonly lead?: ReactNode;
  readonly context?: ReactNode;
  readonly details?: ReactNode;
  readonly sourceAddress: string;
  readonly errorCode?: OpaqueErrorCode | DetailsErrorCode | string;
  readonly diagnosticId?: string;
  readonly invocationId?: string;
  readonly action?: InvocationAction;
  readonly descriptionSlot?: (detail: string) => ReactNode;
}) {
  const [retrying, setRetrying] = useState(false);
  const [done, setDone] = useState(false);
  const [actionError, setActionError] = useState<string>();

  // Reset per-entry button state when inspecting a different invocation.
  useEffect(() => {
    setRetrying(false);
    setDone(false);
    setActionError(undefined);
  }, [invocationId, sourceAddress]);

  const state = useJevDecisions({
    channelId: jev?.channelId ?? "",
    messageId: jev?.messageId ?? "",
    sourceMention: jev?.sourceMention,
    invocationId: jev?.invocationId,
    rejectedAt: jev?.rejectedAt,
    enabled: Boolean(jev && jev.channelId && jev.messageId),
  });
  const decided = state.decisions.length > 0;
  const effectiveParameters = jev?.parameters ?? decision?.parameters;
  const placed = Boolean(effectiveParameters?.placement);
  const steps = decided
    ? view.steps
        .filter((step) => step.label !== "Read as a request" && !(placed && step.label === "Environment selected"))
        .map((step) => (step.label === "Environment selected" ? { ...step, label: "Machine selected" } : step))
    : view.steps;

  const Icon = invocationStatusIcon(view);
  const duration = view.terminal && view.tone === "success" ? invocationStartupDuration(steps) : null;

  const runAction = async () => {
    if (!action || retrying) return;
    setActionError(undefined);
    setRetrying(true);
    try {
      await action.run();
      setDone(true);
    } catch {
      setActionError(action.failure);
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className={`app-invocation-detail-body ${TONE_VARS_CLASS}`} data-tone={view.tone}>
      {/* Layer 1: Verdict + primary action + compact selected routing summary */}
      <div className="app-invocation-current flex items-center gap-2 text-[13.5px] [&_svg]:text-[var(--invocation-color)]">
        <AnimatedIcon
          icon={Icon}
          size={15}
          aria-hidden="true"
          className={
            view.animate
              ? "app-invocation-spinner animate-[invocation-spin_1.4s_linear_infinite] motion-reduce:animate-none"
              : undefined
          }
        />
        <strong className="font-[650] text-foreground">{view.label}</strong>
        {duration && (
          <span className="rounded-full bg-foreground/[0.06] px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
            {duration}
          </span>
        )}
      </div>

      {view.detail && (
        descriptionSlot ? descriptionSlot(view.detail) : <p className={INVOCATION_DESC_CLASS}>{view.detail}</p>
      )}

      {action && !done && (
        <button
          type="button"
          className="app-invocation-retry mt-2.5 border-0 px-3 py-2 rounded-lg bg-primary text-[12.5px] text-primary-foreground font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-wait pointer-coarse:min-h-[44px]"
          disabled={retrying}
          onClick={() => void runAction()}
        >
          {retrying ? action.busyLabel : action.label}
        </button>
      )}
      {action?.explanation && !done && <p className={INVOCATION_DESC_CLASS}>{action.explanation}</p>}
      {done && <p role="status" className={INVOCATION_DESC_CLASS}>Sent.</p>}
      {actionError && <p role="alert" className="app-invocation-action-error mt-1.5 text-[12px] text-destructive">{actionError}</p>}

      {jev?.invocationId && (
        state.cause ? (
          <p role="status" className={INVOCATION_DESC_CLASS}>Cause: {state.cause}</p>
        ) : !state.loaded && state.busy ? (
          <p className={INVOCATION_DESC_CLASS}>Checking failure reason…</p>
        ) : state.loaded && !state.cursor ? (
          <p className={INVOCATION_DESC_CLASS}>Detailed failure reason was not retained.</p>
        ) : null
      )}

      {lead}

      {(decided || decision || effectiveParameters) && (
        <RoutingSummaryCard decisions={state.decisions} parameters={effectiveParameters} decision={decision} />
      )}

      {/* Layer 2: Compact Startup Timeline */}
      {steps.length > 0 && <InvocationSteps steps={steps} label="Invocation progress" />}

      {context}

      {/* Layer 3: Collapsed Routing Candidates, Choices & Raw Diagnostics */}
      {(decided || decision || effectiveParameters) && (
        <RoutingEvidenceDisclosures decisions={state.decisions} parameters={effectiveParameters} decision={decision} />
      )}

      <details className="app-invocation-request group/details my-2.5 border-t border-border/70 pt-2.5 text-[12px] text-muted-foreground [&_code]:mt-1 [&_code]:block [&_code]:[overflow-wrap:anywhere]">
        <summary className="flex cursor-pointer list-none items-center justify-between py-0.5 text-[11.5px] font-semibold text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
          <span>Details</span>
          <ChevronRight size={13} className="shrink-0 transition-transform group-open/details:rotate-90" aria-hidden="true" />
        </summary>
        <div className="mt-2 space-y-1.5">
          {decided && <JevInputDisclosure decisions={state.decisions} />}
          {details}
          {jev && <JevDecisionFiles state={state} />}
          <p className="m-0 pt-1 text-[11px] font-medium text-muted-foreground">Invocation address</p>
          <code className="rounded bg-foreground/[0.04] px-2 py-1 text-[11px] text-foreground">{sourceAddress}</code>
          {errorCode && <p className={INVOCATION_CODE_CLASS}>{detailsErrorCodeText(toDetailsErrorCode(errorCode))}</p>}
          {diagnosticId && <p className={INVOCATION_CODE_CLASS}>{diagnosticId}</p>}
          {invocationId && <p className={INVOCATION_CODE_CLASS}>Invocation {invocationId.slice(-12)}</p>}
        </div>
      </details>
    </div>
  );
}

/**
 * Right-rail drill-in panel rendered inside `DocumentDetailsDrawerFrame`
 * (docked `xl+` rail on desktop, slide-over on tablet, full-screen paper sheet
 * on phone). Replaces the giant document-blocking hover popover.
 */
export function InvocationInspectorPanel({
  entry,
  hideHeader = false,
  onBack,
  onLocateMessage,
  onOpenTrace,
}: {
  readonly entry: InvocationInspectorEntry;
  /** True when `DocumentDetailsDrawerFrame`'s overlay header already renders Back + title. */
  readonly hideHeader?: boolean;
  readonly onBack: () => void;
  readonly onLocateMessage?: (messageId: string) => void;
  readonly onOpenTrace?: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Don't hijack Escape while an editor/input/completion is actively handling it.
      const active = document.activeElement;
      if (
        active instanceof HTMLInputElement
        || active instanceof HTMLTextAreaElement
        || (active instanceof HTMLElement && active.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      onBack();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onBack]);

  const canLocate = Boolean(entry.sourceMessageId && onLocateMessage);
  const canTrace = Boolean(onOpenTrace);

  return (
    <section
      id="invocation-inspector-panel"
      data-testid="invocation-inspector"
      data-invocation-id={entry.id}
      data-tone={entry.view.tone}
      aria-label={`Invocation details for ${entry.plainTitle}`}
      className={`app-invocation-inspector flex min-h-0 flex-1 flex-col ${TONE_VARS_CLASS}`}
    >
      <div className="app-material-scroll-viewport min-h-0 flex-1 overflow-y-auto">
        <div className="app-material-scroll-content min-h-full p-4">
          {!hideHeader && (
            <header className="mb-3 flex items-start gap-2 border-b border-border/60 pb-2.5">
              <button
                type="button"
                onClick={onBack}
                title="Back to details"
                aria-label="Back to details"
                className="-ml-1.5 mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>
              {entry.face && (
                <div className="mt-0.5 shrink-0">
                  <Face of={entry.face} size="xs" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h2 className="m-0 truncate text-[13.5px] font-[650] leading-tight text-foreground">
                  {entry.title}
                </h2>
                <p className="m-0 mt-0.5 truncate text-[11.5px] leading-tight text-muted-foreground">
                  {entry.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={onBack}
                title="Close invocation details"
                aria-label="Close invocation details"
                className="-mr-1.5 mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </header>
          )}

          {(canLocate || canTrace) && (
            <div className="mb-3 flex flex-wrap items-center gap-1.5">
              {canLocate && (
                <button
                  type="button"
                  onClick={() => onLocateMessage?.(entry.sourceMessageId!)}
                  className={ACTION_PILL_CLASS}
                >
                  <ArrowUpRight className="size-3" aria-hidden="true" />
                  <span>Locate</span>
                </button>
              )}
              {canTrace && (
                <button
                  type="button"
                  onClick={() => onOpenTrace?.()}
                  className={ACTION_PILL_CLASS}
                >
                  <Activity className="size-3" aria-hidden="true" />
                  <span>Trace</span>
                </button>
              )}
            </div>
          )}

          <InvocationDetailBody
            view={entry.view}
            jev={entry.jev}
            decision={entry.decision}
            lead={entry.lead}
            context={entry.context}
            details={entry.details}
            sourceAddress={entry.sourceAddress}
            errorCode={entry.errorCode}
            diagnosticId={entry.diagnosticId}
            invocationId={entry.invocationId}
            action={entry.action}
          />
        </div>
      </div>
    </section>
  );
}
