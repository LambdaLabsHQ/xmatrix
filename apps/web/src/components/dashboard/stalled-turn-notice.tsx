"use client";

import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { useOnboardingLocale } from "@/lib/onboarding-locale";
import { PROBLEM_COPY } from "@/lib/problem-copy";
import { ProblemCard } from "./problem-card";
import type { StalledTurnNoticeInfo } from "./turn-failure";

/**
 * Localized problem card for a Hub `turn_stalled` notice.
 * Structured metadata drives the heading; the Hub's English record stays in Details.
 */
export function StalledTurnNotice({
  info,
  body,
  spaceId,
  token,
  userId,
  actions,
}: {
  info: StalledTurnNoticeInfo;
  body: string;
  spaceId: string | null;
  token: string | null;
  userId: string;
  actions?: ReactNode;
}) {
  const locale = useOnboardingLocale(spaceId, token, userId);
  const copy = PROBLEM_COPY[locale];
  const stalled = copy.stalledTurn;
  return (
    <ProblemCard
      icon={<AlertTriangle className="size-[18px]" />}
      title={stalled.title(info.address, info.stalledMinutes, info.stalledTurns)}
      explanation={stalled.explanation}
      stepsLabel={stalled.stepsLabel}
      steps={stalled.steps}
      actions={actions}
      detailsLabel={copy.detailsLabel}
      details={<pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-xs">{body}</pre>}
    />
  );
}
