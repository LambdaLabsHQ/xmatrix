"use client";

import { agentPresetById, type AgentRegistrationSummary } from "@xmatrix/protocol";
import type { OnboardingCopy } from "@/lib/onboarding-copy";
import { Face } from "./face";
import { HarnessSignedOutBody } from "./harness-sign-in";

/* An agent brought in whose own program is signed out on its machine looks
   ready and answers nothing. Onboarding names the program and the machine and
   offers the sign-in in the same place (signedOutRegistrations), or turning
   it off there for a person who does not mean to use it. When other agents are
   already ready (`compact`), signed-out items group cleanly by machine below
   the primary action instead of repeating long prose sentences per agent. */
export function SignedOutAgents({ registrations, token, userId, copy, compact = false }: {
  registrations: readonly AgentRegistrationSummary[]; token: string | null | undefined; userId: string | undefined;
  copy: OnboardingCopy;
  /** Compact grouped list used as a secondary section below ready agents. */
  compact?: boolean;
}) {
  if (!token || !userId || registrations.length === 0) return null;
  if (!compact) {
    return registrations.map((registration) => (
      <div key={JSON.stringify(registration.key)} className="mt-3" data-testid="signed-out-agent">
        <HarnessSignedOutBody registration={registration} token={token} userId={userId} copy={copy}
          program={agentPresetById(registration.key.harness)?.displayName ?? registration.displayName}
          machine={registration.machineName} agent={registration} />
      </div>
    ));
  }

  const byMachine = new Map<string, AgentRegistrationSummary[]>();
  for (const registration of registrations) {
    const group = byMachine.get(registration.machineName) ?? [];
    group.push(registration);
    byMachine.set(registration.machineName, group);
  }

  return (
    <div className="mt-4 border-t border-border pt-3 space-y-3" data-testid="signed-out-agents-compact">
      {[...byMachine.entries()].map(([machine, group]) => (
        <div key={machine}>
          <p className="text-[13px] font-medium text-muted-foreground">
            {copy.notSignedInGroupTitle(machine, group.length)}
          </p>
          <ul className="m-0 mt-1.5 list-none p-0">
            {group.map((registration) => {
              const program = agentPresetById(registration.key.harness)?.displayName ?? registration.displayName;
              return (
                <li
                  key={JSON.stringify(registration.key)}
                  data-testid="signed-out-agent"
                  className="border-b border-border py-2 last:border-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <Face
                        of={{ kind: "agent", name: program, harness: registration.key.harness }}
                        size="sm"
                        className="shrink-0"
                      />
                      <span className="truncate text-[14px] font-semibold leading-5 text-foreground">
                        {program}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <HarnessSignedOutBody
                        registration={registration}
                        token={token}
                        userId={userId}
                        copy={copy}
                        program={program}
                        machine={registration.machineName}
                        agent={registration}
                        compact
                      />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
