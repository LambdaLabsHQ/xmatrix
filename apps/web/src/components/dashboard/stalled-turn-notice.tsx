"use client";

import { useContext } from "react";
import { AlertTriangle } from "lucide-react";
import { actionClass } from "@/components/ui/action-tone";
import { useOnboardingLocale } from "@/lib/onboarding-locale";
import { PROBLEM_COPY } from "@/lib/problem-copy";
import { LiveWorkControlsContext } from "./live-work-mark";
import { ProblemCard, ProblemSettledFold, type ProblemNoticeContextProps } from "./problem-card";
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
      <ProblemSettledFold
        foldAttr="stalled"
        icon={<AlertTriangle aria-hidden="true" className="size-3.5 shrink-0 opacity-65" />}
        summary={stalled.settledSummary(address, info.stalledMinutes, repeatCount)}
      >
        {slip}
      </ProblemSettledFold>
    );
  }

  return slip;
}
