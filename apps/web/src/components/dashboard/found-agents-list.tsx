"use client";

import { useMemo, useState } from "react";
import { agentPresetForLauncher, type AgentAccessMode } from "@xmatrix/protocol";
import { ChevronDown, ChevronRight, Loader2 } from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { welcomeStepButton } from "./welcome-row";
import { ErrorSlip } from "@/components/ui/error-notice";
import { statusChipClass } from "@/components/ui/status-tone";
import type { OnboardingCopy } from "@/lib/onboarding-copy";
import { cn } from "@/lib/utils";
import { AgentAccessLines, resolveInlineAccessMap, useCandidateAccessStates } from "./agent-access";
import { Face } from "./face";
import {
  compactFullAccessTokens,
  effectiveInlineMode,
  isCandidateSelected,
  isCandidateSignedIn,
  isCandidateSignedOut,
  orderFoundCandidates,
  type InlineCandidateAccess,
} from "./found-agents-access";
import { HarnessSignedOutBody } from "./harness-sign-in";
import { CandidateUpdateButton } from "./harness-update-button";
import type { useInstalledHarnesses } from "./use-installed-harnesses";

const RADIO_TRACK_CLASS =
  "inline-flex shrink-0 items-center rounded-[8px] bg-(--app-action-fill) p-[2px]";

const RADIO_OPTION_CLASS = cn(
  "inline-flex cursor-pointer items-center justify-center rounded-[6px] border-0 px-1.5 py-0.5 text-[11px] leading-4 whitespace-nowrap transition-colors sm:px-2 sm:text-[12px]",
  "text-(--app-action-ink-muted) hover:text-(--app-action-ink)",
  "aria-checked:bg-(--app-action-fill-primary) aria-checked:font-semibold aria-checked:text-(--app-action-ink)",
  "disabled:cursor-not-allowed disabled:opacity-50",
);

export function InlineAccessModeControl({
  name,
  access,
  mode,
  disabled,
  copy,
  onChange,
}: {
  name: string;
  access: InlineCandidateAccess;
  mode: AgentAccessMode;
  disabled?: boolean;
  copy: OnboardingCopy;
  onChange: (mode: AgentAccessMode) => void;
}) {
  if (access.confirmedMode) {
    return (
      <span className="text-[12px] leading-4 text-muted-foreground whitespace-nowrap">
        {access.confirmedMode === "full" ? copy.accessFull : copy.accessAsk}
        {" · "}
        {copy.accessConfirmed}
      </span>
    );
  }
  if (!access.modes.includes("ask")) {
    return (
      <span className="text-[12px] leading-4 text-muted-foreground whitespace-nowrap">
        {copy.accessFull}
      </span>
    );
  }
  return (
    <div
      role="radiogroup"
      aria-label={copy.accessLabel(name)}
      className={RADIO_TRACK_CLASS}
    >
      {(["full", "ask"] as const).map((choice) => (
        <button
          key={choice}
          type="button"
          role="radio"
          aria-checked={mode === choice}
          disabled={disabled}
          onClick={() => onChange(choice)}
          className={RADIO_OPTION_CLASS}
        >
          {choice === "full" ? copy.accessFull : copy.accessAsk}
        </button>
      ))}
    </div>
  );
}

export function InlineAccessSummary({
  name,
  access,
  mode,
  copy,
  className,
}: {
  name: string;
  access: InlineCandidateAccess;
  mode: AgentAccessMode;
  copy: OnboardingCopy;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const tokens = useMemo(() => compactFullAccessTokens(access.fullAccess), [access.fullAccess]);
  const summary = mode === "ask"
    ? copy.accessAskShort
    : tokens.length > 0
      ? (
        <>
          <code className="font-mono text-[11px]">{tokens.join(" · ")}</code>
          {access.fullAccess.approvesRequests ? <> · {copy.accessAutoAllowShort}</> : null}
        </>
      )
      : access.fullAccess.approvesRequests
        ? copy.accessAutoAllowShort
        : copy.accessNoArgsShort;

  return (
    <div className={cn("text-[12px] leading-4 text-muted-foreground", className)}>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="min-w-0 break-words">{summary}</span>
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((current) => !current)}
          className="inline-flex shrink-0 items-center gap-0.5 text-[12px] leading-4 text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
        >
          {expanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
          {expanded ? copy.accessHideDetails : copy.accessDetails}
        </button>
      </div>
      {expanded && (
        <div className="mt-2 space-y-1.5 rounded-[8px] bg-(--app-action-fill) px-2.5 py-2 text-[12px] leading-5 text-foreground">
          {mode === "full" ? (
            <>
              <p className="font-semibold">{copy.accessWithFull(name)}</p>
              <AgentAccessLines grant={access.fullAccess} name={name} />
              <p className="text-muted-foreground">{copy.accessFullEffect}</p>
            </>
          ) : (
            <p className="text-muted-foreground">{copy.accessAskEffect}</p>
          )}
        </div>
      )}
    </div>
  );
}

type InstalledCandidate = ReturnType<typeof useInstalledHarnesses>["candidates"][number];

export function CandidateFace({ candidate, className }: { candidate: InstalledCandidate; className?: string }) {
  return (
    <Face
      of={{ kind: "agent", name: candidate.preset.displayName, harness: candidate.preset.id }}
      size="sm"
      className={cn("shrink-0", className)}
    />
  );
}

export function CandidateName({ candidate, copy }: {
  candidate: InstalledCandidate;
  copy: OnboardingCopy;
}) {
  const signedOut = isCandidateSignedOut(candidate);
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <span className="text-[14px] font-semibold leading-5 text-foreground">{candidate.preset.displayName}</span>
      {!isCandidateSignedIn(candidate) && (
        <span className={statusChipClass(signedOut ? "attention" : "secondary", "px-1.5 py-0 text-[11px] leading-4")}>
          {signedOut ? copy.notSignedInBadge : copy.unknownLoginBadge}
        </span>
      )}
    </span>
  );
}

export function CandidateInlineFooter({
  fleet,
  candidate,
  access,
  mode,
  showAccessSummary,
  signedOut,
  copy,
  className,
  onSignedIn,
}: {
  fleet: ReturnType<typeof useInstalledHarnesses>;
  candidate: InstalledCandidate;
  access: InlineCandidateAccess | undefined;
  mode: AgentAccessMode;
  showAccessSummary: boolean;
  signedOut: boolean;
  copy: OnboardingCopy;
  className?: string;
  onSignedIn?: () => void;
}) {
  return (
    <>
      {showAccessSummary && access && (
        <InlineAccessSummary
          name={candidate.preset.displayName}
          access={access}
          mode={mode}
          copy={copy}
          className={cn("mt-1", className)}
        />
      )}

      {signedOut && fleet.token && (
        <div className={cn("mt-2", className)} data-testid="found-agent-sign-in">
          <HarnessSignedOutBody
            registration={{ key: candidate.key, machineName: candidate.machineName }}
            token={fleet.token}
            userId={candidate.key.ownerUserId}
            copy={copy}
            program={candidate.preset.displayName}
            machine={candidate.machineName}
            compact
            onSignedIn={onSignedIn}
          />
        </div>
      )}

      {candidate.tooOld && (
        <div className={cn("mt-1.5 text-[12px] leading-5 text-muted-foreground", className)}>
          <p>{copy.tooOld(candidate.tooOld)}{copy.gap}{copy.nothingUntilUpdated}</p>
          {candidate.daemon.status === "online" && (
            <div className="mt-1">
              <CandidateUpdateButton fleet={fleet} candidate={candidate} tooOld={candidate.tooOld} />
            </div>
          )}
        </div>
      )}
    </>
  );
}

export function BulkAccessModeBar({
  disabled,
  copy,
  onSetAll,
  className,
}: {
  disabled: boolean;
  copy: OnboardingCopy;
  onSetAll: (mode: AgentAccessMode) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <span>{copy.accessAll}</span>
      {(["full", "ask"] as const).map((mode, index) => (
        <span key={mode} className="contents">
          {index > 0 && <span aria-hidden="true">·</span>}
          <button
            type="button"
            disabled={disabled}
            onClick={() => onSetAll(mode)}
            className="font-medium text-foreground underline-offset-2 hover:underline disabled:opacity-50"
          >
            {mode === "full" ? copy.accessFull : copy.accessAsk}
          </button>
        </span>
      ))}
    </div>
  );
}

export function useInlineAccessModes(
  candidates: readonly InstalledCandidate[],
  accessById: ReadonlyMap<string, InlineCandidateAccess>,
) {
  const [chosenModes, setChosenModes] = useState<ReadonlyMap<string, AgentAccessMode>>(() => new Map());
  const askCapableUnconfirmed = useMemo(
    () => candidates.filter((candidate) => {
      const access = accessById.get(candidate.id);
      return Boolean(access && !access.confirmedMode && access.modes.includes("ask"));
    }),
    [candidates, accessById],
  );
  const setModeFor = (id: string, mode: AgentAccessMode) => {
    setChosenModes((current) => new Map(current).set(id, mode));
  };
  const setModeForAll = (mode: AgentAccessMode) => {
    setChosenModes((current) => {
      const next = new Map(current);
      for (const candidate of askCapableUnconfirmed) next.set(candidate.id, mode);
      return next;
    });
  };
  return { chosenModes, askCapableUnconfirmed, setModeFor, setModeForAll };
}

/** Inline configurable list shown right after xMatrix finds installed agents.
 * Owners choose which agents to bring in and each agent's access mode directly
 * in the list so clicking Bring them in adds them immediately without a modal. */
export function FoundAgentsList({
  fleet,
  copy,
  onAfterEnable,
  submitLabel,
}: {
  fleet: ReturnType<typeof useInstalledHarnesses>;
  copy: OnboardingCopy;
  /** Called right after enabling succeeds (e.g. to immediately answer an unanswered message). */
  onAfterEnable?: (enabled: readonly InstalledCandidate[]) => Promise<void> | void;
  /** Optional override for the primary submit button label when an extra follow-up runs. */
  submitLabel?: (selectedCount: number, allSelected: boolean) => string;
}) {
  const [selectionOverrides, setSelectionOverrides] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const [search, setSearch] = useState("");
  const [resolving, setResolving] = useState(false);

  const orderedCandidates = useMemo(
    () => orderFoundCandidates(fleet.candidates),
    [fleet.candidates],
  );
  const accessById = useCandidateAccessStates(fleet.token, orderedCandidates);
  const { chosenModes, askCapableUnconfirmed, setModeFor, setModeForAll } = useInlineAccessModes(
    orderedCandidates,
    accessById,
  );
  const query = search.trim().toLowerCase();
  const searchPreset = agentPresetForLauncher(query);

  const visibleCandidates = useMemo(() => {
    if (!query) return orderedCandidates;
    return orderedCandidates.filter(({ preset, machineName }) =>
      searchPreset?.id === preset.id
      || [preset.displayName, preset.runtime, preset.id, machineName].some((value) =>
        value.toLowerCase().includes(query)),
    );
  }, [orderedCandidates, query, searchPreset]);

  const selectedCandidates = useMemo(
    () => orderedCandidates.filter((candidate) => isCandidateSelected(candidate, selectionOverrides)),
    [orderedCandidates, selectionOverrides],
  );

  const uniqueMachines = useMemo(
    () => new Set(orderedCandidates.map((candidate) => candidate.machineName)).size,
    [orderedCandidates],
  );

  const busy = Boolean(fleet.pending) || fleet.enablingAll || resolving;
  const allSelected = selectedCandidates.length === orderedCandidates.length;

  function toggleCandidate(candidate: (typeof orderedCandidates)[number]) {
    setSelectionOverrides((current) => new Map(current).set(candidate.id, !isCandidateSelected(candidate, current)));
  }

  function handleSignedIn(candidateId: string) {
    setSelectionOverrides((current) => new Map(current).set(candidateId, true));
  }

  function setAllSelected(selectAll: boolean) {
    setSelectionOverrides(
      new Map(orderedCandidates.map((candidate) => [candidate.id, selectAll] as const)),
    );
  }

  async function submit() {
    if (busy || !fleet.ready || !fleet.token || selectedCandidates.length === 0) return;
    setResolving(true);
    try {
      const confirmed = await resolveInlineAccessMap(fleet.token, selectedCandidates, accessById, chosenModes);
      const enabled = await fleet.enableCandidates(selectedCandidates, confirmed);
      if (enabled.length > 0 && onAfterEnable) {
        await onAfterEnable(enabled);
      }
    } finally {
      setResolving(false);
    }
  }

  const intro = fleet.candidates.length <= 3
    ? copy.found(copy.listNames(fleet.candidates.map((candidate) => candidate.preset.displayName)))
    : copy.foundCount(fleet.candidates.length);

  const buttonLabel = busy
    ? copy.enabling
    : !selectedCandidates.length ? copy.chooseAgents
    : submitLabel
      ? submitLabel(selectedCandidates.length, allSelected)
      : allSelected
        ? copy.bringThemIn
        : copy.bringSelectedIn(selectedCandidates.length);

  return (
    <div role="status">
      <p>{intro}</p>

      {fleet.candidates.length > 5 && (
        <div className="mt-2">
          <input
            type="search"
            aria-label={copy.findAgent}
            placeholder={copy.findAgent}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="w-full rounded-lg border border-border bg-transparent px-3 py-1.5 text-sm"
          />
        </div>
      )}

      {fleet.candidates.length > 1 && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12px] leading-4 text-muted-foreground">
          <div className="flex items-center gap-2">
            <span>{copy.selectedCount(selectedCandidates.length, fleet.candidates.length)}</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => setAllSelected(!allSelected)}
              className="font-medium text-foreground underline-offset-2 hover:underline disabled:opacity-50"
            >
              {allSelected ? copy.selectNone : copy.selectAll}
            </button>
          </div>
          {askCapableUnconfirmed.length >= 2 && (
            <BulkAccessModeBar disabled={busy} copy={copy} onSetAll={setModeForAll} />
          )}
        </div>
      )}

      <ul className="m-0 mt-2 list-none p-0" data-testid="found-agents-list">
        {visibleCandidates.map((candidate) => {
          const checked = isCandidateSelected(candidate, selectionOverrides);
          const signedOut = isCandidateSignedOut(candidate);
          const access = accessById.get(candidate.id)!;
          const mode = effectiveInlineMode(access, chosenModes.get(candidate.id));
          const showMachine = uniqueMachines > 1 || candidate.daemon.status !== "online";
          return (
            <li
              key={candidate.id}
              data-testid="found-agent-row"
              data-harness={candidate.preset.id}
              data-signed-out={signedOut ? "true" : undefined}
              className={cn(
                "border-b border-border py-2.5 last:border-0",
                !checked && isCandidateSignedIn(candidate) && "opacity-55",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
                <label className={cn("flex min-w-0 flex-1 cursor-pointer items-center gap-1.5", !checked && signedOut && "opacity-75")}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={busy}
                    aria-label={uniqueMachines > 1
                      ? `${candidate.preset.displayName} (${candidate.machineName})`
                      : candidate.preset.displayName}
                    onChange={() => toggleCandidate(candidate)}
                    className="size-4 shrink-0 cursor-pointer accent-foreground"
                  />
                  <CandidateFace candidate={candidate} />
                  <span className="min-w-0">
                    <CandidateName candidate={candidate} copy={copy} />
                    {showMachine && (
                      <span className="block truncate text-[12px] leading-4 text-muted-foreground">
                        {candidate.daemon.status === "online"
                          ? candidate.machineName
                          : `${candidate.machineName} · ${copy.offlineInstalled}`}
                      </span>
                    )}
                  </span>
                </label>

                {(!signedOut || checked) && (
                  <InlineAccessModeControl
                    name={candidate.preset.displayName}
                    access={access}
                    mode={mode}
                    disabled={busy || !checked}
                    copy={copy}
                    onChange={(next) => setModeFor(candidate.id, next)}
                  />
                )}
              </div>

              <CandidateInlineFooter
                fleet={fleet}
                candidate={candidate}
                access={access}
                mode={mode}
                showAccessSummary={checked}
                signedOut={signedOut}
                copy={copy}
                className="pl-6"
                onSignedIn={() => handleSignedIn(candidate.id)}
              />
            </li>
          );
        })}
      </ul>

      {query && visibleCandidates.length === 0 && (
        <p className="mt-2 text-[13px] text-muted-foreground">{copy.noReportedMatch}</p>
      )}

      {fleet.error && <ErrorSlip className="mt-2" message={fleet.error} />}

      <button
        type="button"
        disabled={!fleet.ready || busy || selectedCandidates.length === 0}
        onClick={() => void submit()}
        className={welcomeStepButton}
      >
        {busy ? <AnimatedIcon icon={Loader2} className="size-4 animate-spin" /> : null}
        {buttonLabel}
      </button>
    </div>
  );
}
