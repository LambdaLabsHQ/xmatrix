"use client";

import { createContext, memo, useContext, useState } from "react";
import { ChevronRight, Loader2, Square, Terminal } from "lucide-react";
import { pageAuthorColor, type ChannelActivity } from "@xmatrix/protocol";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { cn } from "@/lib/utils";
import { AGENT_WORK_ACTION_CLASS, useNow } from "./agent-work-intent";
import { WORK_FOLD, WORK_FOLD_HEAD, WorkActivityFold, WorkFoldSteps } from "./conversation-activity-row";
import { DiffStatSummary, sumStepDiffStats } from "./unified-diff-view";
import { useInstanceLiveProgress } from "./use-channel-live";
import { mergePersistedAndLiveSteps, summarizeWorkSteps, workTallyLine } from "./work-activity-summary";

/**
 * Stops an Instance from the row that shows its work. Provided by the
 * workspace shell, which owns lifecycle requests; absent elsewhere, and then
 * a row offers no Stop.
 */
export type LiveWorkControls = Readonly<{
  stop: (instanceId: string) => void;
  stopping: ReadonlySet<string>;
  openTrace?: (instanceId: string) => void;
}>;

export const LiveWorkControlsContext = createContext<LiveWorkControls | null>(null);

/**
 * Shown when the pointer is on a live row or focus is in it, and always where
 * nothing hovers. Keeps its room in the row, so it does not shift when it appears.
 */
const LIVE_ROW_ON_ATTENTION =
  "opacity-0 transition-opacity group-hover/live:opacity-100 group-focus-within/live:opacity-100 [@media(hover:none)]:opacity-100";

/**
 * The words saying what an Agent is doing: a band of light crosses them, as
 * over "Thinking" in ChatGPT and Claude Desktop. The words are in the text
 * colour and a mask dims them outside the band, so they are legible at every
 * point of the sweep. A mask, not a clipped background: the app's surfaces
 * flatten `background-image` on what they hold, and the words went invisible.
 * Still and undimmed for anyone who asked for less motion.
 */
export const LIVE_DOING = [
  "app-live-doing text-foreground [mask-size:250%_100%] [-webkit-mask-size:250%_100%]",
  "[mask-image:linear-gradient(100deg,rgb(0_0_0/0.62)_0%,rgb(0_0_0/0.62)_38%,#000_50%,rgb(0_0_0/0.62)_62%,rgb(0_0_0/0.62)_100%)]",
  "[-webkit-mask-image:linear-gradient(100deg,rgb(0_0_0/0.62)_0%,rgb(0_0_0/0.62)_38%,#000_50%,rgb(0_0_0/0.62)_62%,rgb(0_0_0/0.62)_100%)]",
  "animate-[app-live-doing-sweep_2.2s_linear_infinite]",
  "motion-reduce:animate-none motion-reduce:[mask-image:none] motion-reduce:[-webkit-mask-image:none]",
].join(" ");

/** `12s`, `3m 05s`, `1h 02m`: how long a stretch of work has run. */
export function workElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

function useLiveWorkStatus(instanceId: string | undefined, fallback: string) {
  const progress = useInstanceLiveProgress(instanceId);
  const now = useNow(1000, Boolean(progress));
  const step = progress ? (progress.detail ? `${progress.label} · ${progress.detail}` : progress.label) : fallback;
  const elapsed = progress ? workElapsed(now - progress.since) : "";
  const tally = progress
    ? [
      elapsed,
      progress.actions > 0 ? `${progress.actions} ${progress.actions === 1 ? "action" : "actions"}` : "",
    ].filter(Boolean).join(" · ")
    : "";
  return { progress, step, tally };
}

function LiveWorkTraceButton({
  instanceId,
  compact = false,
}: {
  instanceId: string | undefined;
  compact?: boolean;
}) {
  const controls = useContext(LiveWorkControlsContext);
  if (!controls?.openTrace || !instanceId) return null;
  return (
    <button
      type="button"
      aria-label="Open trace"
      title="Open trace"
      className={cn(
        AGENT_WORK_ACTION_CLASS,
        "shrink-0 focus-visible:opacity-100",
        compact && "h-6! px-1.5! sm:px-2!",
        LIVE_ROW_ON_ATTENTION,
      )}
      data-action="trace"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        controls.openTrace?.(instanceId);
      }}
    >
      <Terminal className="size-3" aria-hidden="true" />
      <span>Trace</span>
    </button>
  );
}

function LiveWorkStopButton({
  instanceId,
  compact = false,
}: {
  instanceId: string | undefined;
  compact?: boolean;
}) {
  const controls = useContext(LiveWorkControlsContext);
  const [armed, setArmed] = useState(false);
  if (!controls || !instanceId) return null;
  const stopping = controls.stopping.has(instanceId);
  return (
    <button type="button" disabled={stopping}
      aria-label={armed ? "Confirm stop" : "Stop"}
      className={cn(
        AGENT_WORK_ACTION_CLASS,
        "shrink-0 focus-visible:opacity-100 data-[armed]:opacity-100",
        compact && "h-6! px-1.5! sm:px-2!",
        LIVE_ROW_ON_ATTENTION,
      )}
      data-action="stop" data-armed={armed || undefined}
      onBlur={() => setArmed(false)}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!armed) { setArmed(true); return; }
        setArmed(false);
        controls.stop(instanceId);
      }}>
      {stopping
        ? <AnimatedIcon icon={Loader2} className="size-3 animate-spin" aria-hidden="true" />
        : <Square className="size-3" aria-hidden="true" />}
      <span>{armed ? "Confirm" : "Stop"}</span>
    </button>
  );
}

/**
 * Header mark for a reply still being written: the step it is on, elapsed time
 * and action count on hover, and Stop.
 */
export const LiveWorkMark = memo(function LiveWorkMark({
  instanceId,
  fallback = "Writing",
  reply,
}: {
  instanceId: string | undefined;
  /** Said when the Instance reports no step, as when its runtime does not report live output. */
  fallback?: string;
  /**
   * The row is this reply, still being written or on its way as a message. Once its Instance has moved on,
   * what the Instance does next is its work row's to say, so this row says nothing more.
   */
  reply?: string;
}) {
  const { progress, step, tally } = useLiveWorkStatus(instanceId, fallback);

  if (reply && progress && progress.reply !== reply) return null;
  return (
    <span className="app-live-work-mark inline-flex min-w-0 max-w-full flex-1 items-center gap-1.5 text-[11px] text-muted-foreground"
      data-step={progress?.label}>
      <span role="status" aria-label={step} className="inline-flex min-w-0 items-center gap-1">
        <span className={`min-w-0 truncate text-[13px] ${LIVE_DOING}`} title={step}>{step}</span>
      </span>
      {tally && (
        <span className={`ml-auto shrink-0 pl-2 tabular-nums ${LIVE_ROW_ON_ATTENTION}`}>{tally}</span>
      )}
      <LiveWorkStopButton instanceId={instanceId} />
    </span>
  );
});

/**
 * An in-progress stretch of an Agent's work, styled identically to a finished
 * stretch (`WorkActivityFold`): a headerless tinted pill naming its Agent with
 * a small face, the step it is on (with a light sweep), elapsed time and
 * action count, and a chevron that opens the steps recorded so far in the same
 * ruled list.
 */
export const LiveWorkFold = memo(function LiveWorkFold({
  instanceId,
  who,
  fallback = "Working",
  others,
  persisted,
  workMessageId,
  open,
  onToggle,
}: {
  instanceId: string;
  who: { name: string };
  fallback?: string;
  others?: readonly string[];
  /** Durably persisted in-progress work checkpoint, when already stored in history. */
  persisted?: Extract<ChannelActivity, { kind: "work" }>;
  /** Channel message id of `persisted`, used to match live frames for the same stretch. */
  workMessageId?: string;
  open: boolean;
  onToggle: () => void;
}) {
  const rawProgress = useInstanceLiveProgress(instanceId);
  const movedOn = Boolean(
    persisted && workMessageId && rawProgress?.workMessageId && rawProgress.workMessageId !== workMessageId,
  );
  const progress = movedOn ? undefined : rawProgress;
  const persistedSince = persisted ? Date.parse(persisted.startedAt) : Number.NaN;
  const since = Number.isFinite(persistedSince) ? persistedSince : progress?.since;
  const now = useNow(1000, since !== undefined && !movedOn);

  if (movedOn && persisted) {
    return <WorkActivityFold activity={persisted} who={who} />;
  }

  const liveSteps = (progress?.steps ?? []).map((entry) => ({
    tool: entry.tool,
    ...(entry.detail ? { detail: entry.detail } : {}),
    ...(entry.diff ? { diff: entry.diff } : {}),
    at: new Date(entry.at).toISOString(),
  }));
  const persistedSteps = persisted?.steps ?? [];
  const steps = persisted ? mergePersistedAndLiveSteps(persistedSteps, liveSteps) : liveSteps;
  const hasSteps = steps.length > 0;
  const actions = Math.max(steps.length, progress?.actions ?? 0);
  const elapsed = since !== undefined ? workElapsed(now - since) : "";
  const runningTally = elapsed ? workTallyLine(elapsed, actions) : "";
  const lastPersisted = persistedSteps[persistedSteps.length - 1];
  const fallbackStep = lastPersisted
    ? (lastPersisted.detail ? `${lastPersisted.tool} · ${lastPersisted.detail}` : lastPersisted.tool)
    : fallback;
  const step = progress ? (progress.detail ? `${progress.label} · ${progress.detail}` : progress.label) : fallbackStep;
  const stepSummary = summarizeWorkSteps(steps);
  const isPhase = progress ? (progress.label === "Thinking" || progress.label === "Writing") : false;
  const diffSummary = sumStepDiffStats(steps);
  const caretColor = pageAuthorColor({ kind: "agent", id: instanceId });
  const statusSummaryTitle = runningTally ? `${runningTally} · ${step}` : step;
  const actionsLabel = actions > 0 ? `${actions} ${actions === 1 ? "action" : "actions"}` : "";
  const head = (
    <>
      <span className="min-w-0 shrink truncate font-semibold text-foreground/80">{who.name}</span>
      {elapsed ? (
        <>
          <span
            data-work-elapsed
            className="shrink-0 whitespace-nowrap tabular-nums"
            title={statusSummaryTitle}
          >
            working {elapsed}
          </span>
          {actionsLabel && (
            <span className="hidden shrink-0 whitespace-nowrap tabular-nums sm:inline">
              <span aria-hidden="true" className="opacity-50">{" · "}</span>
              {actionsLabel}
            </span>
          )}
          <span className="hidden min-w-0 flex-1 truncate sm:inline" title={statusSummaryTitle}>
            <span aria-hidden="true" className="opacity-50">{" · "}</span>
            <span role="status" aria-label={step} className={LIVE_DOING}>{step}</span>
          </span>
        </>
      ) : (
        <span className="min-w-0 flex-1 truncate tabular-nums" title={statusSummaryTitle}>
          <span role="status" aria-label={step} className={LIVE_DOING}>{step}</span>
        </span>
      )}
      <DiffStatSummary added={diffSummary.added} removed={diffSummary.removed} />
      {hasSteps && (
        <ChevronRight aria-hidden="true"
          className={cn("size-3 shrink-0 opacity-75 transition-transform", open && "rotate-90")} />
      )}
    </>
  );

  return (
    <div className={cn(WORK_FOLD, "group/live")} data-work-steps={steps.length} data-step={progress?.label ?? lastPersisted?.tool}>
      <div className="flex min-w-0 flex-nowrap items-center gap-1 sm:gap-1.5">
        {hasSteps ? (
          <button type="button" aria-expanded={open}
            title={stepSummary || statusSummaryTitle || undefined}
            className={cn(WORK_FOLD_HEAD, "min-w-0 flex-initial cursor-pointer text-left hover:text-foreground")}
            data-action="steps"
            onClick={(event) => { event.preventDefault(); event.stopPropagation(); onToggle(); }}>
            {head}
          </button>
        ) : (
          <span className={cn(WORK_FOLD_HEAD, "min-w-0 flex-initial")}>{head}</span>
        )}
        {others && others.length > 0 && (
          <span className="shrink-0 whitespace-nowrap" title={others.join(", ")}>
            · +{others.length} {others.length === 1 ? "other" : "others"} working
          </span>
        )}
        <span className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <LiveWorkTraceButton instanceId={instanceId} compact />
          <LiveWorkStopButton instanceId={instanceId} compact />
        </span>
      </div>
      {open && hasSteps && (
        <WorkFoldSteps
          steps={steps}
          activeStepIndex={isPhase ? -1 : steps.length - 1}
          {...(isPhase && progress ? { liveTail: progress.label } : {})}
          liveClassName={LIVE_DOING}
          liveCaretColor={caretColor}
        />
      )}
    </div>
  );
});
