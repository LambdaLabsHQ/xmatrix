"use client";

import type { AgentAccessMode } from "@xmatrix/protocol";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { statusChipClass } from "@/components/ui/status-tone";
import { harnessTooOldSentence } from "@xmatrix/protocol";
import { ONBOARDING_COPY, type OnboardingCopy } from "@/lib/onboarding-copy";
import { resolveInlineAccessMap } from "./agent-access";
import { Face } from "./face";
import {
  effectiveInlineMode,
  isCandidateSignedOut,
  orderFoundCandidates,
  type InlineCandidateAccess,
} from "./found-agents-access";
import { InlineAccessModeControl, InlineAccessSummary } from "./found-agents-list";
import { HarnessSignedOutBody } from "./harness-sign-in";
import { harnessSpaceSwitch } from "./harness-space-switch";
import { CandidateUpdateButton } from "./harness-update-button";
import type { useInstalledHarnesses } from "./use-installed-harnesses";

/** Installed candidates which have no active registration yet. Existing
 * registrations keep their activity and configuration rows in Agents. */
export function InstalledHarnessSwitchList({
  fleet,
  onlyNew = false,
  accessById,
  chosenModes,
  onChooseMode,
  copy = ONBOARDING_COPY.en,
}: {
  fleet: ReturnType<typeof useInstalledHarnesses>;
  onlyNew?: boolean;
  accessById?: ReadonlyMap<string, InlineCandidateAccess>;
  chosenModes?: ReadonlyMap<string, AgentAccessMode>;
  onChooseMode?: (candidateId: string, mode: AgentAccessMode) => void;
  copy?: OnboardingCopy;
}) {
  const candidates = orderFoundCandidates(
    fleet.candidates.filter((candidate) => !onlyNew || !candidate.registration),
  );
  return <div className="space-y-1" data-testid="installed-harness-switches">
    {fleet.error && <div className="space-y-2 pb-2">
      <p role="alert" className="text-sm text-destructive">{fleet.error}</p>
      <Button size="sm" variant="outline" onClick={() => {
        void fleet.daemons.refetch(); void fleet.catalog.refetch();
      }}>Try again</Button>
    </div>}
    {fleet.ready && candidates.map((candidate) => {
      const toggle = harnessSpaceSwitch(candidate.registration);
      const pending = fleet.pending && fleet.pending.key.machineId === candidate.key.machineId &&
        fleet.pending.key.harness === candidate.key.harness ? fleet.pending : null;
      const access = accessById?.get(candidate.id);
      const signedOut = isCandidateSignedOut(candidate);
      const showInlineAccess = Boolean(access && toggle?.create && !toggle.on);
      const mode = access ? effectiveInlineMode(access, chosenModes?.get(candidate.id)) : "full";
      const rowDisabled = Boolean(fleet.pending) || fleet.enablingAll;

      async function handleSwitch(on: boolean) {
        if (on && showInlineAccess && fleet.token && accessById && chosenModes) {
          const confirmed = await resolveInlineAccessMap(fleet.token, [candidate], accessById, chosenModes);
          await fleet.set(candidate.key, candidate.preset, true, confirmed);
          return;
        }
        await fleet.set(candidate.key, candidate.preset, on);
      }

      return <div key={candidate.id} data-harness={candidate.preset.id} data-signed-out={signedOut ? "true" : undefined}
        className="border-b border-border py-3 last:border-0">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-2.5 text-sm">
            <Face
              of={{ kind: "agent", name: candidate.preset.displayName, harness: candidate.preset.id }}
              size="sm"
              className="mt-0.5 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="font-semibold">{candidate.preset.displayName}</p>
                  {signedOut && (
                    <span className={statusChipClass("attention", "px-1.5 py-0 text-[11px] leading-4")}>
                      {copy.notSignedInBadge}
                    </span>
                  )}
                </div>
                {showInlineAccess && access && onChooseMode && !signedOut && (
                  <InlineAccessModeControl
                    name={candidate.preset.displayName}
                    access={access}
                    mode={mode}
                    disabled={rowDisabled}
                    copy={copy}
                    onChange={(next) => onChooseMode(candidate.id, next)}
                  />
                )}
              </div>
              <p className="text-xs text-muted-foreground">{candidate.tooOld ? harnessTooOldSentence(candidate.tooOld)
                : `${candidate.machineName} · ${candidate.daemon.status === "online" ? copy.installedStatus : copy.offlineInstalled}`}</p>
              {showInlineAccess && access && !signedOut && (
                <InlineAccessSummary
                  name={candidate.preset.displayName}
                  access={access}
                  mode={mode}
                  copy={copy}
                  className="mt-1"
                />
              )}
              {signedOut && fleet.token && (
                <div className="mt-2">
                  <HarnessSignedOutBody
                    registration={{ key: candidate.key, machineName: candidate.machineName }}
                    token={fleet.token}
                    userId={candidate.key.ownerUserId}
                    copy={copy}
                    program={candidate.preset.displayName}
                    machine={candidate.machineName}
                    compact
                  />
                </div>
              )}
              {candidate.tooOld && candidate.daemon.status === "online" && (
                <div className="mt-1.5"><CandidateUpdateButton fleet={fleet} candidate={candidate} tooOld={candidate.tooOld} /></div>
              )}
            </div>
          </div>
          {toggle ? <Switch checked={pending ? pending.on : toggle.on} disabled={rowDisabled}
            label={`Enabled: ${candidate.preset.displayName} on ${candidate.machineName}`}
            onChange={(on) => void handleSwitch(on)} />
            : <span className="text-xs text-muted-foreground">Sharing request pending</span>}
        </div>
      </div>;
    })}
  </div>;
}
