"use client";

import { createContext, memo, type MouseEvent, type ReactNode, useContext, useState } from "react";
import { ChevronRight, Loader2, Square } from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { cn } from "@/lib/utils";
import { useNow } from "./agent-work-intent";
import { useInstanceLiveProgress } from "./use-channel-live";
import { summarizeWorkSteps, WORK_FOLD_HEAD_CLASS, workTallyLine } from "./work-activity-summary";
import { WorkStepList } from "./work-activity-steps";

/**
 * Stops an Instance from the row that shows its work. Provided by the
 * workspace shell, which owns lifecycle requests; absent elsewhere, and then
 * a row offers no Stop.
 */
export type LiveWorkControls = Readonly<{
  stop: (instanceId: string) => void;
  stopping: ReadonlySet<string>;
}>;

export const LiveWorkControlsContext = createContext<LiveWorkControls | null>(null);

/**
 * Shown when the pointer is on a live row or focus is in it, and always where
 * nothing hovers. Keeps its room in the row so it does not shift when revealed.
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
const LIVE_DOING = [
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

function LiveStopButton({ instanceId, controls }: { instanceId: string; controls: LiveWorkControls }) {
  const [armed, setArmed] = useState(false);
  const stopping = controls.stopping.has(instanceId);
  return (
    <button
      type="button"
      disabled={stopping}
      aria-label={armed ? "Confirm stop" : "Stop"}
      className={cn("app-agent-work-action shrink-0 focus-visible:opacity-100 data-[armed]:opacity-100", LIVE_ROW_ON_ATTENTION)}
      data-action="stop"
      data-armed={armed || undefined}
      onBlur={() => setArmed(false)}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!armed) { setArmed(true); return; }
        setArmed(false);
        controls.stop(instanceId);
      }}
    >
      {stopping
        ? <AnimatedIcon icon={Loader2} className="size-3 animate-spin" aria-hidden="true" />
        : <Square className="size-3" aria-hidden="true" />}
      <span>{armed ? "Confirm" : "Stop"}</span>
    </button>
  );
}

/**
 * What an Agent's live row says while it works or writes. When `who` is given
 * (a standalone work block under no message header), it draws the same compact
 * pill as `WorkActivityFold` — avatar, name, always-visible elapsed time and
 * action tally, the current step with a sweep of light, and a toggle for the
 * step trail — so finishing settles in place without jumping height.
 */
export const LiveWorkMark = memo(function LiveWorkMark({
  instanceId,
  fallback = "Writing",
  others,
  open,
  onToggle,
  who,
  reply,
}: {
  instanceId: string | undefined;
  /** Said when the Instance reports no step, as when its runtime does not report live output. */
  fallback?: string;
  others?: readonly string[];
  /** Whether the row lists its steps below, and how to change that: a row with a place for them passes both. */
  open?: boolean;
  onToggle?: () => void;
  /** Whose work it is, drawn on the pill itself: the row carries no message header. */
  who?: { name: string; face: ReactNode };
  /**
   * The row is this reply, still being written or on its way as a message. Once its Instance has moved on,
   * what the Instance does next is its work row's to say, so this row says nothing more.
   */
  reply?: string;
}) {
  const progress = useInstanceLiveProgress(instanceId);
  const controls = useContext(LiveWorkControlsContext);
  const now = useNow(1000, Boolean(progress));
  const step = progress ? (progress.detail ? `${progress.label} · ${progress.detail}` : progress.label) : fallback;
  const elapsed = progress ? workElapsed(now - progress.since) : "";
  const canToggle = Boolean(onToggle && progress && progress.steps.length > 0);
  const handleToggle = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    onToggle?.();
  };

  if (reply && progress && progress.reply !== reply) return null;

  if (who) {
    const runningTally = progress ? workTallyLine(elapsed, progress.actions) : "";
    const stepSummary = progress ? summarizeWorkSteps(progress.steps) : "";
    return (
      <span className="app-live-work-mark inline-flex min-w-0 max-w-full items-center gap-1.5" data-step={progress?.label}>
        <span
          className={cn(WORK_FOLD_HEAD_CLASS, canToggle && "cursor-pointer hover:text-foreground")}
          title={stepSummary || undefined}
          onClick={canToggle ? handleToggle : undefined}
        >
          {who.face}
          <span className="shrink-0 font-semibold text-foreground/80">{who.name}</span>
          {runningTally && (
            <>
              <span className="shrink-0 tabular-nums">{runningTally}</span>
              <span aria-hidden="true" className="shrink-0 opacity-50">·</span>
            </>
          )}
          <span role="status" aria-label={step} className="inline-flex min-w-0 items-center">
            <span className={cn("min-w-0 truncate", LIVE_DOING)} title={step}>{step}</span>
          </span>
          {others && others.length > 0 && (
            <span className="shrink-0" title={others.join(", ")}>
              · +{others.length} {others.length === 1 ? "other" : "others"}
            </span>
          )}
          {canToggle && (
            <button
              type="button"
              aria-expanded={Boolean(open)}
              aria-label={open ? "Hide steps" : "Show steps"}
              className="inline-flex shrink-0 items-center rounded opacity-75 hover:opacity-100"
              data-action="steps"
              onClick={handleToggle}
            >
              <ChevronRight aria-hidden="true" className={cn("size-3 transition-transform", open && "rotate-90")} />
            </button>
          )}
        </span>
        {controls && instanceId && <LiveStopButton instanceId={instanceId} controls={controls} />}
      </span>
    );
  }

  const headerTally = progress
    ? [elapsed, progress.actions > 0 ? `${progress.actions} ${progress.actions === 1 ? "action" : "actions"}` : ""]
      .filter(Boolean).join(" · ")
    : "";

  return (
    <span className="app-live-work-mark inline-flex min-w-0 max-w-full flex-1 items-center gap-1.5 text-[11px] text-muted-foreground"
      data-step={progress?.label}>
      <span role="status" aria-label={step} className="inline-flex min-w-0 items-center gap-1">
        <span className={`min-w-0 truncate text-[13px] ${LIVE_DOING}`} title={step}>{step}</span>
      </span>
      {headerTally && (
        <span className={`ml-auto shrink-0 pl-2 tabular-nums ${LIVE_ROW_ON_ATTENTION}`}>{headerTally}</span>
      )}
      {controls && instanceId && <LiveStopButton instanceId={instanceId} controls={controls} />}
    </span>
  );
});

/**
 * The steps of the stretch of work an Agent is in, oldest first, under its
 * work pill: a grouped summary plus each timestamped step, ending with the
 * active tool or live phase (`Thinking…`). Matches `WorkActivityFold`.
 */
export const LiveWorkSteps = memo(function LiveWorkSteps({ instanceId }: { instanceId: string }) {
  const progress = useInstanceLiveProgress(instanceId);
  if (!progress || progress.steps.length === 0) return null;
  const isPhase = progress.label === "Thinking" || progress.label === "Writing";
  return (
    <div data-work-steps={progress.steps.length}>
      <WorkStepList
        steps={progress.steps}
        activeStepIndex={isPhase ? -1 : progress.steps.length - 1}
        {...(isPhase ? { liveTail: progress.label } : {})}
        liveClassName={LIVE_DOING}
      />
    </div>
  );
});
