"use client";

import { useMemo, useState } from "react";
import { agentPresetForLauncher, type AgentAccessMode } from "@xmatrix/protocol";
import { ChevronDown, ChevronRight, Loader2 } from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { actionClass } from "@/components/ui/action-tone";
import { ErrorSlip } from "@/components/ui/error-notice";
import type { OnboardingCopy } from "@/lib/onboarding-copy";
import { cn } from "@/lib/utils";
import { AgentAccessLines, resolveInlineAccessMap, useCandidateAccessStates } from "./agent-access";
import { Face } from "./face";
import {
  compactFullAccessTokens,
  effectiveInlineMode,
  type InlineCandidateAccess,
} from "./found-agents-access";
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

/** Inline configurable list shown right after xMatrix finds installed agents.
 * Owners choose which agents to bring in and each agent's access mode directly
 * in the list so clicking Bring them in adds them immediately without a modal. */
export function FoundAgentsList({
  fleet,
  copy,
}: {
  fleet: ReturnType<typeof useInstalledHarnesses>;
  copy: OnboardingCopy;
}) {
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(() => new Set());
  const [chosenModes, setChosenModes] = useState<ReadonlyMap<string, AgentAccessMode>>(() => new Map());
  const [search, setSearch] = useState("");
  const [resolving, setResolving] = useState(false);

  const accessById = useCandidateAccessStates(fleet.token, fleet.candidates);
  const query = search.trim().toLowerCase();
  const searchPreset = agentPresetForLauncher(query);

  const visibleCandidates = useMemo(() => {
    if (!query) return fleet.candidates;
    return fleet.candidates.filter(({ preset, machineName }) =>
      searchPreset?.id === preset.id
      || [preset.displayName, preset.runtime, preset.id, machineName].some((value) =>
        value.toLowerCase().includes(query)),
    );
  }, [fleet.candidates, query, searchPreset]);

  const selectedCandidates = useMemo(
    () => fleet.candidates.filter((candidate) => !excluded.has(candidate.id)),
    [fleet.candidates, excluded],
  );

  const uniqueMachines = useMemo(
    () => new Set(fleet.candidates.map((candidate) => candidate.machineName)).size,
    [fleet.candidates],
  );

  const askCapableUnconfirmed = useMemo(
    () => fleet.candidates.filter((candidate) => {
      const access = accessById.get(candidate.id);
      return Boolean(access && !access.confirmedMode && access.modes.includes("ask"));
    }),
    [fleet.candidates, accessById],
  );

  const busy = Boolean(fleet.pending) || fleet.enablingAll || resolving;
  const allSelected = selectedCandidates.length === fleet.candidates.length;

  function toggleCandidate(id: string) {
    setExcluded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function setAllSelected(selectAll: boolean) {
    setExcluded(selectAll ? new Set() : new Set(fleet.candidates.map((candidate) => candidate.id)));
  }

  function setModeFor(id: string, mode: AgentAccessMode) {
    setChosenModes((current) => {
      const next = new Map(current);
      next.set(id, mode);
      return next;
    });
  }

  function setModeForAll(mode: AgentAccessMode) {
    setChosenModes((current) => {
      const next = new Map(current);
      for (const candidate of askCapableUnconfirmed) next.set(candidate.id, mode);
      return next;
    });
  }

  async function submit() {
    if (busy || !fleet.ready || !fleet.token || selectedCandidates.length === 0) return;
    setResolving(true);
    try {
      const confirmed = await resolveInlineAccessMap(fleet.token, selectedCandidates, accessById, chosenModes);
      await fleet.enableCandidates(selectedCandidates, confirmed);
    } finally {
      setResolving(false);
    }
  }

  const intro = fleet.candidates.length <= 3
    ? copy.found(copy.listNames(fleet.candidates.map((candidate) => candidate.preset.displayName)))
    : copy.foundCount(fleet.candidates.length);

  const buttonLabel = busy
    ? copy.enabling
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
            <div className="flex items-center gap-1.5">
              <span>{copy.accessAll}</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => setModeForAll("full")}
                className="font-medium text-foreground underline-offset-2 hover:underline disabled:opacity-50"
              >
                {copy.accessFull}
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => setModeForAll("ask")}
                className="font-medium text-foreground underline-offset-2 hover:underline disabled:opacity-50"
              >
                {copy.accessAsk}
              </button>
            </div>
          )}
        </div>
      )}

      <ul className="m-0 mt-2 list-none p-0" data-testid="found-agents-list">
        {visibleCandidates.map((candidate) => {
          const checked = !excluded.has(candidate.id);
          const access = accessById.get(candidate.id)!;
          const mode = effectiveInlineMode(access, chosenModes.get(candidate.id));
          const showMachine = uniqueMachines > 1 || candidate.daemon.status !== "online";
          return (
            <li
              key={candidate.id}
              data-testid="found-agent-row"
              data-harness={candidate.preset.id}
              className={cn(
                "border-b border-border py-2.5 last:border-0",
                !checked && "opacity-55",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={busy}
                    aria-label={uniqueMachines > 1
                      ? `${candidate.preset.displayName} (${candidate.machineName})`
                      : candidate.preset.displayName}
                    onChange={() => toggleCandidate(candidate.id)}
                    className="size-4 shrink-0 cursor-pointer accent-foreground"
                  />
                  <Face
                    of={{ kind: "agent", name: candidate.preset.displayName, harness: candidate.preset.id }}
                    size="sm"
                    className="shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="block text-[14px] font-semibold leading-5 text-foreground">
                      {candidate.preset.displayName}
                    </span>
                    {showMachine && (
                      <span className="block truncate text-[12px] leading-4 text-muted-foreground">
                        {candidate.daemon.status === "online"
                          ? candidate.machineName
                          : `${candidate.machineName} · ${copy.offlineInstalled}`}
                      </span>
                    )}
                  </span>
                </label>

                <InlineAccessModeControl
                  name={candidate.preset.displayName}
                  access={access}
                  mode={mode}
                  disabled={busy || !checked}
                  copy={copy}
                  onChange={(next) => setModeFor(candidate.id, next)}
                />
              </div>

              {checked && (
                <InlineAccessSummary
                  name={candidate.preset.displayName}
                  access={access}
                  mode={mode}
                  copy={copy}
                  className="mt-1 pl-6"
                />
              )}

              {candidate.tooOld && (
                <div className="mt-1.5 pl-6 text-[12px] leading-5 text-muted-foreground">
                  <p>{copy.tooOld(candidate.tooOld)}{copy.gap}{copy.nothingUntilUpdated}</p>
                  {candidate.daemon.status === "online" && (
                    <div className="mt-1">
                      <CandidateUpdateButton fleet={fleet} candidate={candidate} tooOld={candidate.tooOld} />
                    </div>
                  )}
                </div>
              )}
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
        className={actionClass({ variant: "primary", size: "sm" }, "mt-3")}
      >
        {busy ? <AnimatedIcon icon={Loader2} className="size-4 animate-spin" /> : null}
        {buttonLabel}
      </button>
    </div>
  );
}
