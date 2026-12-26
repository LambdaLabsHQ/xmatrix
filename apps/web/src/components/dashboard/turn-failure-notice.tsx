"use client";

import { useContext, useState } from "react";
import { AlertTriangle } from "lucide-react";
import type { AgentFailureEvidence, CommandResultProblemHandoff } from "@xmatrix/protocol";
import {
  cleanProviderFailureSummary,
  turnFailureSummary,
  turnProblem,
  type UsageLimitHandoffLiveState,
} from "./turn-failure";
import { useOnboardingLocale } from "@/lib/onboarding-locale";
import { PROBLEM_COPY } from "@/lib/problem-copy";
import { LiveWorkControlsContext } from "./live-work-mark";
import { ProblemCard, type ProblemNoticeContextProps } from "./problem-card";
import {
  InlineHandoffAction,
  UsageLimitHandoffNotice,
  formatAutoHandoffFailureCopy,
  formatQuotaResetUtc,
} from "./usage-limit-handoff";

/* The original error leads. Recorded evidence supplies next steps, never a
   replacement for the program's own cause. Full diagnostics stay in Details. */
export function TurnFailureNotice({
  evidence,
  agent,
  body,
  continued = false,
  handoff,
  handoffLiveState,
  sourceInstanceId,
  sourceHarness,
  sourceMachineId,
  sourceOwnerUserId,
  channelId,
  onJumpToMessage,
  spaceId,
  token,
  userId,
  actions,
  footerAction,
}: ProblemNoticeContextProps & {
  evidence: AgentFailureEvidence;
  /** The Agent as the Channel names it. */
  agent: string;
  body: string;
  /** That Agent posted its own later message, so this turn is no longer waiting on a reply. */
  continued?: boolean;
  /** Live auto or manual handoff transition recorded on this failure card. */
  handoff?: CommandResultProblemHandoff;
  /** Successor live presence and reply settlement projected from the timeline. */
  handoffLiveState?: UsageLimitHandoffLiveState;
  /** Predecessor instanceId for inline manual handoff when auto-handoff did not launch. */
  sourceInstanceId?: string;
  sourceHarness?: string;
  sourceMachineId?: string;
  sourceOwnerUserId?: string;
  channelId?: string;
  onJumpToMessage?: (messageId: string) => void;
}) {
  const locale = useOnboardingLocale(spaceId, token, userId);
  const copy = PROBLEM_COPY[locale];
  const controls = useContext(LiveWorkControlsContext);
  const [manualHandoff, setManualHandoff] = useState<CommandResultProblemHandoff | null>(null);
  const problemKey = turnProblem(evidence);
  const problem = copy.turn[problemKey];
  const summary = cleanProviderFailureSummary(turnFailureSummary(body));
  const reset = formatQuotaResetUtc(evidence.usageLimit?.resetsAt, locale);
  const resetLabel = reset ? copy.quotaResets(reset) : undefined;
  const effectiveHandoff = handoff?.status === "handed_off" ? handoff : (manualHandoff ?? handoff);

  if (
    problemKey === "usage_limited"
    && effectiveHandoff
    && (effectiveHandoff.status === "handing_off" || effectiveHandoff.status === "handed_off")
  ) {
    return (
      <UsageLimitHandoffNotice
        handoff={effectiveHandoff}
        liveState={handoffLiveState}
        agent={agent}
        sourceHarness={sourceHarness}
        body={body}
        resetLabel={resetLabel}
        locale={locale}
        detailsLabel={copy.detailsLabel}
        footerAction={footerAction}
        onJumpToMessage={onJumpToMessage}
      />
    );
  }

  const isUsageLimited = problemKey === "usage_limited";
  const canInlineHandoff = Boolean(isUsageLimited && !continued && sourceInstanceId && controls?.handoff);
  const failedHandoffCopy = isUsageLimited && effectiveHandoff?.status === "failed"
    ? formatAutoHandoffFailureCopy(effectiveHandoff.reasonCode, locale)
    : undefined;

  const explanation = failedHandoffCopy
    ? (resetLabel ? `${failedHandoffCopy} ${resetLabel}` : failedHandoffCopy)
    : resetLabel
      ? resetLabel
      : !summary
        ? (problem.explanation || copy.noProviderDetail)
        : undefined;

  const inlineHandoffButton = canInlineHandoff && sourceInstanceId ? (
    <InlineHandoffAction
      sourceInstanceId={sourceInstanceId}
      sourceAgent={agent}
      sourceHarness={sourceHarness}
      sourceMachineId={sourceMachineId}
      sourceOwnerUserId={sourceOwnerUserId}
      channelId={channelId}
      locale={locale}
      variant="primary"
      onHandedOff={(next) => setManualHandoff(next)}
    />
  ) : null;

  const combinedActions = inlineHandoffButton || actions ? (
    <>
      {inlineHandoffButton}
      {actions}
    </>
  ) : undefined;

  return (
    <ProblemCard
      icon={<AlertTriangle className="size-[18px]" />}
      tone={isUsageLimited && canInlineHandoff ? "attention" : "alert"}
      title={summary || problem.title(agent)}
      explanation={explanation}
      {...(continued
        ? { status: { resolved: true, label: copy.turn.continued(agent) } }
        : {
            stepsLabel: problemKey === "no_status" ? copy.turn.continueLabel : copy.stepsLabel,
            steps: problem.steps,
            collapseSteps: canInlineHandoff,
          })}
      actions={combinedActions}
      footerAction={footerAction}
      detailsLabel={copy.detailsLabel}
      details={<pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-xs">{body}</pre>}
    />
  );
}
