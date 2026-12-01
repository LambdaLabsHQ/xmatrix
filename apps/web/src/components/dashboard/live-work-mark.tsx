"use client";

import { createContext, memo, useContext, useState } from "react";
import { ChevronRight, Loader2, Square } from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { useNow } from "./agent-work-intent";
import { sumStepDiffStats, WorkStepDiffRow } from "./unified-diff-view";
import { useInstanceLiveProgress } from "./use-channel-live";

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
 * nothing hovers: how long the work has run, how many tools it used, and Stop.
 * They keep their room in the row, so it does not shift when they appear.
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

/**
 * What an Agent's live row says while it works or writes: the step it is on
 * (thinking, writing, or a tool and what the tool works on), how long this
 * stretch has run and how many tools it has used, and a Stop. Who else is at
 * work beyond the rows shown is named here too.
 */
export const LiveWorkMark = memo(function LiveWorkMark({
  instanceId,
  fallback = "Writing",
  others,
  open,
  onToggle,
  inBody = false,
  reply,
}: {
  instanceId: string | undefined;
  /** Said when the Instance reports no step, as when its runtime does not report live output. */
  fallback?: string;
  others?: readonly string[];
  /** Whether the row lists its steps below, and how to change that: a row with a place for them passes both. */
  open?: boolean;
  onToggle?: () => void;
  /** The mark stands where the row's words would: what the Agent is doing reads at the size of a message's text. */
  inBody?: boolean;
  /**
   * The row is this reply, still being written or on its way as a message. Once its Instance has moved on,
   * what the Instance does next is its work row's to say, so this row says nothing more.
   */
  reply?: string;
}) {
  const progress = useInstanceLiveProgress(instanceId);
  const controls = useContext(LiveWorkControlsContext);
  const now = useNow(1000, Boolean(progress));
  const [armed, setArmed] = useState(false);
  const stopping = Boolean(instanceId && controls?.stopping.has(instanceId));
  const step = progress ? (progress.detail ? `${progress.label} · ${progress.detail}` : progress.label) : fallback;
  const tally = progress
    ? [workElapsed(now - progress.since), progress.actions > 0 ? `${progress.actions} ${progress.actions === 1 ? "action" : "actions"}` : ""]
      .filter(Boolean).join(" · ")
    : "";

  if (reply && progress && progress.reply !== reply) return null;
  return (
    <span className="app-live-work-mark inline-flex min-w-0 max-w-full flex-1 items-center gap-1.5 text-[11px] text-muted-foreground"
      data-step={progress?.label}>
      <span role="status" aria-label={step} className="inline-flex min-w-0 items-center gap-1">
        {/* What the Agent is doing is the one thing this row is for: it reads as words, and the light crossing
            them says the work is going on, so there is no spinner beside them. */}
        <span className={`min-w-0 truncate ${inBody ? "text-[15px] leading-6" : "text-[13px]"} ${LIVE_DOING}`} title={step}>{step}</span>
      </span>
      {onToggle && progress && progress.steps.length > 0 && (
        <button type="button" aria-expanded={Boolean(open)} aria-label={open ? "Hide steps" : "Show steps"}
          className="inline-flex shrink-0 items-center rounded hover:text-foreground" data-action="steps"
          onClick={(event) => { event.preventDefault(); event.stopPropagation(); onToggle(); }}>
          <ChevronRight aria-hidden="true" className={open ? "size-3 rotate-90 transition-transform" : "size-3 transition-transform"} />
        </button>
      )}
      {tally && (
        <span className={`ml-auto shrink-0 pl-2 tabular-nums ${LIVE_ROW_ON_ATTENTION}`}>{tally}</span>
      )}
      {others && others.length > 0 && (
        <span className="shrink-0" title={others.join(", ")}>
          · +{others.length} {others.length === 1 ? "other" : "others"} working
        </span>
      )}
      {controls && instanceId && (
        <button type="button" disabled={stopping}
          aria-label={armed ? "Confirm stop" : "Stop"}
          className={`app-agent-work-action shrink-0 focus-visible:opacity-100 data-[armed]:opacity-100 ${LIVE_ROW_ON_ATTENTION}`}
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
      )}
    </span>
  );
});

/**
 * The steps of the stretch of work an Agent is in, oldest first, under its
 * work row: the tool and what it works on, as its runtime names them. The
 * finished stretch lists the same steps from its message (`WorkActivityFold`).
 */
export const LiveWorkSteps = memo(function LiveWorkSteps({ instanceId }: { instanceId: string }) {
  const steps = useInstanceLiveProgress(instanceId)?.steps ?? [];
  if (steps.length === 0) return null;
  const openDiffsByDefault = sumStepDiffStats(steps).diffCount <= 3;
  return (
    <ol className="app-work-fold space-y-1 pl-4 text-[12px] text-muted-foreground" data-work-steps={steps.length}>
      {steps.map((step, index) => (
        <li key={`${index}:${step.at}`} className={step.diff ? "flex min-w-0" : "min-w-0 truncate"}
          title={step.diff ? undefined : (step.detail ? `${step.tool} · ${step.detail}` : step.tool)}>
          {step.diff ? (
            <WorkStepDiffRow
              tool={step.tool}
              detail={step.detail}
              diff={step.diff}
              defaultOpen={openDiffsByDefault}
            />
          ) : (
            <><span className="text-foreground">{step.tool}</span>{step.detail && <> · {step.detail}</>}</>
          )}
        </li>
      ))}
    </ol>
  );
});
