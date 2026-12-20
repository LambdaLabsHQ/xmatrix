"use client";

import { useContext, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import type { HarnessSignedOut } from "@xmatrix/protocol";
import { useOnboardingCopy } from "@/lib/onboarding-locale";
import { HandleInSidePanelButton } from "./ask-card";
import { HarnessSignedOutBody, type HarnessSignInTarget } from "./harness-sign-in";
import { ProblemDismissContext } from "./problem-card";
import { useInstalledHarnesses } from "./use-installed-harnesses";

/* A notice whose program needs signing in on its machine: a summon refused
   for it, a turn it refused (its sign-in expired), or an Agent's request for
   it. The machine's owner signs it in here and a refused summon is sent
   again; anyone else reads the notice as written (HARNESS_SIGNED_OUT_NOTICE_KIND).
   Signing in belongs to the machine, so its owner needs no Agent for the
   program in this Space. Where they have one, work it could not take also
   offers turning it off; an Agent's own request is only for the sign-in. */
export function HarnessSignedOutNotice({ signedOut, requestedBy, spaceId, token, userId, onSignedIn, notice, onHandleInSidePanel }: {
  signedOut: HarnessSignedOut; spaceId: string | null; token: string | null; userId: string;
  /** The Agent that asked for this sign-in, when one did. */
  requestedBy?: string;
  /** Sends the refused summon again; false when this viewer cannot. Absent for a failed turn. */
  onSignedIn?: () => Promise<boolean>;
  /** The notice as written, for a viewer who cannot sign this program in. */
  notice: ReactNode;
  /** When set (inline web-page popover), delegates sign-in to the side panel. */
  onHandleInSidePanel?: () => void;
}) {
  const fleet = useInstalledHarnesses(spaceId, token, userId);
  const copy = useOnboardingCopy(spaceId, token, userId);
  const dismiss = useContext(ProblemDismissContext);
  const [resent, setResent] = useState<"sent" | "failed" | "again" | "told" | null>(null);
  const agent = fleet.catalog.data?.registrations.find((candidate) =>
    candidate.key.ownerUserId === userId && candidate.key.machineId === signedOut.machineId &&
    candidate.key.harness === signedOut.harness);
  const target: HarnessSignInTarget | undefined = agent ?? ownedMachineTarget(fleet.daemons.data, userId, signedOut);
  if (!target || !token) return <>{notice}</>;
  if (onHandleInSidePanel) {
    return (
      <div className="app-paper-card max-w-[34rem] text-[15px] leading-6" data-testid="harness-signed-out-notice">
        {notice}
        <div className="mt-3">
          <HandleInSidePanelButton onClick={onHandleInSidePanel} />
        </div>
      </div>
    );
  }
  return (
    <div className="app-paper-card relative max-w-[34rem] text-[15px] leading-6" data-testid="harness-signed-out-notice">
      {dismiss && !requestedBy ? (
        <button
          type="button"
          data-testid="problem-card-dismiss"
          className="absolute right-2 top-2 inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground disabled:pointer-events-none disabled:opacity-45"
          aria-label={dismiss.label}
          title={dismiss.label}
          disabled={dismiss.pending}
          onClick={(event) => {
            event.stopPropagation();
            dismiss.onDismiss();
          }}
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      ) : null}
      {requestedBy && notice}
      <HarnessSignedOutBody registration={target} token={token} userId={userId} copy={copy}
        program={signedOut.program} machine={signedOut.machineName ?? target.machineName}
        agent={requestedBy ? undefined : agent}
        onSignedIn={() => {
          // A refused summon is sent again; a failed turn is the person's to ask again.
          if (requestedBy) { setResent("told"); return; }
          if (!onSignedIn) { setResent("again"); return; }
          void onSignedIn().then((sent) => setResent(sent ? "sent" : "again"), () => setResent("failed"));
        }} />
      {resent && <p role="status" className="mt-2 text-[13px] leading-5 text-muted-foreground">
        {resent === "told" ? copy.tellAgent(requestedBy!) : resent === "sent" ? copy.signedInResent
          : resent === "again" ? copy.sendAgain : copy.resendFailed}</p>}
    </div>
  );
}

/** The viewer's own machine the program is on, when they have no Agent for it here. */
function ownedMachineTarget(daemons: readonly { userId: string; machineId?: string; machineName?: string; name: string }[] | undefined,
  userId: string, signedOut: HarnessSignedOut): HarnessSignInTarget | undefined {
  const daemon = daemons?.find((item) => item.userId === userId && item.machineId === signedOut.machineId);
  return daemon ? { key: { ownerUserId: userId, machineId: signedOut.machineId, harness: signedOut.harness },
    machineName: signedOut.machineName ?? daemon.machineName ?? daemon.name } : undefined;
}
