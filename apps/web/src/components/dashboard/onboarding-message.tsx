"use client";

import { useEffect, useRef } from "react";
import { ArrowRight } from "lucide-react";
import {
  WEB_PROXY_ROUTES, type OnboardingStage,
} from "@xmatrix/protocol";
import { welcomeRow, welcomeStepButton } from "./welcome-row";
import { useOnboardingCopy, useOnboardingLocale } from "@/lib/onboarding-locale";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { BringAgentsIn } from "./bring-agents-in";
import { BringWorkIn } from "./bring-work-in";
import { signedOutRegistrations } from "./registration-health-derive";
import { WelcomeExamples } from "./welcome-examples";
import { SignedOutAgents } from "./signed-out-agents";
import { useInstalledHarnesses } from "./use-installed-harnesses";

/* What xMatrix says to a new person in their welcome conversation. A message
   names only its step; what it shows is read from the facts (the Space's
   agents, the machine's report), so reopening the conversation later shows
   what happened, never a stale command. */

export function OnboardingMessage({ stage, recoverGuide, ...props }: WelcomeProps & {
  stage: OnboardingStage; recoverGuide?: boolean;
}) {
  const { spaceId, token, userId } = props;
  const copy = useOnboardingCopy(spaceId, token, userId);
  // A first message in a new conversation that no agent could answer: xMatrix
  // replies with the same steps that bring one in, under a line saying why.
  if (stage === "connect-agents") return (
    <div data-onboarding-stage="connect-agents">
      <p className="mb-2 text-[15px] leading-6">{copy.unanswered}</p>
      <BringAgentsIn
        spaceId={spaceId}
        token={token}
        userId={userId}
        surface="conversation"
        onAgentsEnabled={props.onAnswerSourceMessage}
      />
    </div>
  );
  if (stage === "bring-agents") return <>
    <BringAgentsMessage spaceId={spaceId} token={token} userId={userId} />
    {recoverGuide && <AgentsInMessage {...props} readyOnly />}
  </>;
  return <AgentsInMessage {...props} />;
}

type WelcomeProps = {
  spaceId: string | null; token: string | null; userId: string; onStartFlow?: () => void;
  /** Dispatches the unanswered message this notice replies to once an agent is enabled. */
  onAnswerSourceMessage?: (harness: string) => Promise<boolean>;
};

// Project missing controls outside the editable document. Never replay a
// deleted body or append a replacement message to recover the UI.
export function WelcomeRecovery({ guide, ...props }: WelcomeProps & { guide: boolean }) {
  return <div className="space-y-3 px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)] empty:hidden">
    <BringAgentsIn {...props} surface="welcome" />
    {guide && <AgentsInMessage {...props} readyOnly />}
  </div>;
}

/* Once an agent is in and can answer, xMatrix says so in the next message.
   One whose program is signed out answers nothing, so it does not count. The
   Hub checks the fact and writes that message once, so asking again only
   replays it. */
function BringAgentsMessage({ spaceId, token, userId }: { spaceId: string | null; token: string | null; userId: string }) {
  const fleet = useInstalledHarnesses(spaceId, token, userId);
  const enabled = (fleet.catalog.data?.registrations ?? []).filter((registration) => registration.state === "enabled");
  const signedOut = signedOutRegistrations(enabled, userId, fleet.daemons.data);
  const agentsIn = fleet.daemons.isSuccess && enabled.length > signedOut.length;
  const locale = useOnboardingLocale(spaceId, token, userId);
  const asked = useRef(false);
  useEffect(() => {
    if (!agentsIn || asked.current || !spaceId || !token) return;
    asked.current = true;
    void xmatrixApiRequest({ url: WEB_PROXY_ROUTES.space_welcome(spaceId), token, method: "POST", body: { locale } })
      .catch((error: unknown) => console.warn("[xmatrix] welcome step unavailable", error));
  }, [agentsIn, spaceId, token, locale]);
  return <BringAgentsIn spaceId={spaceId} token={token} userId={userId} surface="welcome" />;
}

function AgentsInMessage({ spaceId, token, userId, onStartFlow, readyOnly }: WelcomeProps & { readyOnly?: boolean }) {
  const fleet = useInstalledHarnesses(spaceId, token, userId);
  const copy = useOnboardingCopy(spaceId, token, userId);
  const enabled = (fleet.catalog.data?.registrations ?? []).filter((registration) => registration.state === "enabled");
  const signedOut = signedOutRegistrations(enabled, userId, fleet.daemons.data);
  const handles = [...new Set(enabled.filter((registration) => !signedOut.includes(registration))
    .map((registration) => `@${registration.displayName}`))];
  if (readyOnly && (!fleet.daemons.isSuccess || !handles.length)) return null;
  if (handles.length === 0 && signedOut.length === 0) return null;
  // One line plus a direct jump into a fresh Flow where the agent is already standing by.
  // Ready agents and primary actions lead; any signed-out agents follow as a compact secondary list.
  return (
    <div className="app-paper-card max-w-[34rem] text-[15px] leading-6" data-onboarding-stage="agents-in">
      {handles.length > 0 && <>
        <div className={welcomeRow}>
          <div className="col-start-2 text-sm leading-5">
            <p className="[overflow-wrap:anywhere]">{copy.agentsIn(copy.listNames(handles), handles.length === 1)}</p>
            {onStartFlow && (
              <button
                type="button"
                onClick={onStartFlow}
                data-testid="onboarding-start-first-flow"
                className={welcomeStepButton}
              >
                {copy.startFirstFlow}
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        {spaceId && token && <BringWorkIn spaceId={spaceId} token={token} copy={copy} />}
      </>}
      <SignedOutAgents registrations={signedOut} token={token} userId={userId} copy={copy} compact={handles.length > 0} />
      {handles[0] && <WelcomeExamples key={handles[0]} handle={handles[0]} copy={copy} />}
    </div>
  );
}
