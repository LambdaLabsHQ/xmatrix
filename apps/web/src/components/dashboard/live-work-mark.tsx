"use client";

import { createContext, memo, useContext, useState } from "react";
import { Loader2, Square } from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { useNow } from "./agent-work-intent";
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
}: {
  instanceId: string | undefined;
  /** Said when the Instance reports no step, as when its runtime does not report live output. */
  fallback?: string;
  others?: readonly string[];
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

  return (
    <span className="app-live-work-mark inline-flex min-w-0 max-w-full items-center gap-1.5 text-[11px] text-muted-foreground"
      data-step={progress?.label}>
      <span role="status" aria-label={step} className="inline-flex min-w-0 items-center gap-1">
        <AnimatedIcon icon={Loader2} className="size-3 shrink-0 animate-spin" aria-hidden="true" />
        <span className="min-w-0 truncate" title={step}>{step}</span>
      </span>
      {tally && <span className="shrink-0 tabular-nums">{tally}</span>}
      {others && others.length > 0 && (
        <span className="shrink-0" title={others.join(", ")}>
          · +{others.length} {others.length === 1 ? "other" : "others"} working
        </span>
      )}
      {controls && instanceId && (
        <button type="button" disabled={stopping}
          aria-label={armed ? "Confirm stop" : "Stop"}
          className="app-agent-work-action shrink-0" data-action="stop" data-armed={armed || undefined}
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
