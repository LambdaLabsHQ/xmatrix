"use client";

import { useMutation } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { launchRejectionWords } from "@xmatrix/protocol";
import { actionClass } from "@/components/ui/action-tone";
import { useOnboardingLocale } from "@/lib/onboarding-locale";
import { PROBLEM_COPY } from "@/lib/problem-copy";
import { ProblemCard } from "./problem-card";

/* A summon refused before a launch was allocated (LAUNCH_REJECTION_NOTICE_KIND
   or an older `Agent launch failed: … (code)` body): words from the catalog,
   Hub English in Details, and the summon to send again when the viewer wrote it. */
export function LaunchRejectionNotice({ code, hubBody, spaceId, token, userId, onResend }: {
  code: string;
  /** The Hub English notice, kept for CLI/Agent readers and folded under Details. */
  hubBody: string;
  spaceId: string | null; token: string | null; userId: string;
  /** Sends the refused summon again; absent when this viewer did not write it. */
  onResend?: () => Promise<boolean>;
}) {
  const locale = useOnboardingLocale(spaceId, token, userId);
  const copy = PROBLEM_COPY[locale];
  const words = launchRejectionWords(code, locale);
  const again = useMutation({ mutationFn: async () => Boolean(await onResend?.()) });
  const resend = again.isPending ? "sending" : again.data ? "sent" : again.isError || again.data === false ? "failed" : null;
  return (
    <ProblemCard icon={<AlertTriangle className="size-[18px]" />}
      title={words.title}
      explanation={words.explanation}
      stepsLabel={copy.stepsLabel} steps={[...words.steps]}
      actions={onResend && resend !== "sent" ? <>
        <button type="button" className={actionClass({ variant: "primary", size: "sm" })}
          disabled={resend === "sending"} onClick={() => again.mutate()}>
          {resend === "sending" ? copy.sending : copy.sendAgain}
        </button>
        {resend === "failed" && <span role="status" className="text-[13px] text-destructive">{copy.resendFailed}</span>}
      </> : resend === "sent" ? <span role="status" className="text-[13px] text-muted-foreground">{copy.resent}</span> : undefined}
      detailsLabel={copy.detailsLabel}
      details={<>
        <p>{copy.errorCode(code)}</p>
        <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-xs">{hubBody}</pre>
      </>} />
  );
}
