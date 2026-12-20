"use client";

import { useContext } from "react";
import { AlertTriangle, ChevronRight, X } from "lucide-react";
import { actionClass } from "@/components/ui/action-tone";
import { useOnboardingLocale } from "@/lib/onboarding-locale";
import { PROBLEM_COPY } from "@/lib/problem-copy";
import { LiveWorkControlsContext } from "./live-work-mark";
import { ProblemCard, ProblemDismissContext, type ProblemNoticeContextProps } from "./problem-card";
import type { StalledTurnNoticeInfo } from "./turn-failure";

export interface FoldedStalledNoticeEntry {
  readonly id: string;
  readonly body: string;
  readonly sentAt?: string;
}

/**
 * Localized live-document slip for a Hub `turn_stalled` notice.
 *
 * Active stalls stay compact (warm amber paper slip with direct Stop / Trace
 * controls and boilerplate guidance folded under Details). Once the instance
 * is no longer stalled (or historical), the slip automatically collapses into
 * a single quiet expandable trajectory line so it never bloats the document.
 */
export function StalledTurnNotice({
  info,
  body,
  foldedNotices,
  settled = false,
  canStop = false,
  resolvedAddress,
  spaceId,
  token,
  userId,
  actions,
  footerAction,
}: ProblemNoticeContextProps & {
  info: StalledTurnNoticeInfo;
  body: string;
  /** Consecutive merged `turn_stalled` notices in this stretch, oldest first. */
  foldedNotices?: readonly FoldedStalledNoticeEntry[];
  /** True when the instance is known to no longer be stalled or has ended. */
  settled?: boolean;
  /** True when the instance is currently live in this Channel and can be stopped inline. */
  canStop?: boolean;
  /** Fallback `@name:slot` resolved from live roster when legacy metadata omitted `address`. */
  resolvedAddress?: string;
}) {
  const locale = useOnboardingLocale(spaceId, token, userId);
  const copy = PROBLEM_COPY[locale];
  const stalled = copy.stalledTurn;
  const controls = useContext(LiveWorkControlsContext);
  const dismiss = useContext(ProblemDismissContext);
  const address = info.address ?? resolvedAddress;
  const repeatCount = foldedNotices && foldedNotices.length > 1 ? foldedNotices.length : 1;
  const effectiveTurns = Math.max(info.stalledTurns ?? 1, repeatCount);
  const title = stalled.title(address, info.stalledMinutes, effectiveTurns > 1 ? effectiveTurns : info.stalledTurns);
  const countBadge = repeatCount > 1 ? (
    <span
      className="inline-flex items-center rounded-[6px] bg-foreground/[0.06] px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground"
      data-stalled-count={String(repeatCount)}
    >
      {stalled.repeatCount(repeatCount)}
    </span>
  ) : undefined;

  const instanceId = info.instanceId;
  const showInlineStop = Boolean(!settled && canStop && instanceId && controls);
  const stopping = Boolean(instanceId && controls?.stopping.has(instanceId));
  const inlineControls = showInlineStop && instanceId && controls ? (
    <>
      <button
        type="button"
        className={actionClass({ variant: "secondary", size: "sm" })}
        disabled={stopping}
        onClick={() => controls.stop(instanceId)}
      >
        {stopping ? stalled.stopping : stalled.stop}
      </button>
      {controls.openTrace ? (
        <button
          type="button"
          className={actionClass({ variant: "quiet", size: "sm" })}
          onClick={() => controls.openTrace?.(instanceId)}
        >
          {stalled.trace}
        </button>
      ) : null}
    </>
  ) : null;

  const combinedActions = inlineControls || actions ? (
    <>
      {inlineControls}
      {actions}
    </>
  ) : undefined;

  const diagnostics = foldedNotices && foldedNotices.length > 1 ? (
    <div className="space-y-1.5">
      <p className="text-[11.5px] font-medium text-muted-foreground">{stalled.earlierNotices(foldedNotices.length)}</p>
      <div className="max-h-48 space-y-1.5 overflow-auto">
        {foldedNotices.map((entry) => (
          <pre key={entry.id} className="whitespace-pre-wrap break-words font-mono text-xs">
            {entry.body}
          </pre>
        ))}
      </div>
    </div>
  ) : (
    <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-xs">{body}</pre>
  );

  const slip = (
    <ProblemCard
      icon={<AlertTriangle className="size-[15px]" />}
      tone="attention"
      title={title}
      badge={countBadge}
      explanation={settled ? undefined : stalled.explanation}
      stepsLabel={stalled.stepsLabel}
      steps={stalled.steps}
      collapseSteps
      status={settled ? { resolved: true, label: stalled.endedLabel } : undefined}
      actions={settled ? undefined : combinedActions}
      footerAction={footerAction}
      detailsLabel={copy.detailsLabel}
      details={diagnostics}
    />
  );

  if (settled) {
    return (
      <details
        className="group/stalled-fold mt-0.5 w-full max-w-2xl text-[13px] text-muted-foreground"
        data-stalled-fold="settled"
      >
        <summary className="-ml-1.5 inline-flex max-w-full cursor-pointer list-none items-center gap-1.5 rounded-[7px] px-1.5 py-1 text-[12.5px] leading-[1.4] text-muted-foreground transition-colors hover:bg-foreground/[0.04] hover:text-foreground [&::-webkit-details-marker]:hidden">
          <ChevronRight
            aria-hidden="true"
            className="size-3.5 shrink-0 transition-transform group-open/stalled-fold:rotate-90"
          />
          <AlertTriangle aria-hidden="true" className="size-3.5 shrink-0 opacity-65" />
          <span className="min-w-0 truncate">{stalled.settledSummary(address, info.stalledMinutes, repeatCount)}</span>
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
        <div className="mt-1">{slip}</div>
      </details>
    );
  }

  return slip;
}
