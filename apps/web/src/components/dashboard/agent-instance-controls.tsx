"use client";

import { memo, useEffect, useRef, useState } from "react";
import { ArrowRightLeft, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { cn } from "@/lib/utils";
import { AGENT_WORK_ACTION_CLASS } from "./agent-work-intent";
import { listenForOverlayDismissal } from "./use-overlay-dismiss";

export type AgentInstanceControlsProps = Readonly<{
  instanceLabel: string;
  canStop: boolean;
  canReborn: boolean;
  stopping: boolean;
  reborning: boolean;
  onStop: () => void;
  onReborn: () => void;
  onHandoff?: () => void;
  compact?: boolean;
  className?: string;
}>;

/**
 * Shared lifecycle toolbar (Reborn / Handoff / Stop) for a resident Agent
 * Instance in the Trace window header (ensuring controls remain reachable from
 * any surface, including companion side panels without the details rail).
 */
export const AgentInstanceActionButtons = memo(function AgentInstanceActionButtons({
  instanceLabel,
  canStop,
  canReborn,
  stopping,
  reborning,
  onStop,
  onReborn,
  onHandoff,
  compact = false,
  className,
}: AgentInstanceControlsProps) {
  const [armedAction, setArmedAction] = useState<"reborn" | "stop" | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const busy = stopping || reborning;
  const canHandoff = canReborn && Boolean(onHandoff);

  useEffect(() => {
    if (!armedAction) return;
    return listenForOverlayDismissal((event) => {
      if (!(event.target instanceof Node && toolbarRef.current?.contains(event.target))) {
        setArmedAction(null);
      }
    }, () => setArmedAction(null));
  }, [armedAction]);

  if (!canStop) return null;

  const pressArmed = (action: "reborn" | "stop", send: () => void) => {
    if (armedAction !== action) {
      setArmedAction(action);
      return;
    }
    setArmedAction(null);
    send();
  };

  const buttonClass = cn(AGENT_WORK_ACTION_CLASS, compact && "h-6! px-2!");

  return (
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label={`Controls for ${instanceLabel}`}
      className={cn("inline-flex flex-wrap items-center gap-0.5", className)}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {canReborn && (
        <button
          type="button"
          aria-label={armedAction === "reborn" ? `Confirm reborn ${instanceLabel}` : `Reborn ${instanceLabel}`}
          disabled={busy}
          className={buttonClass}
          data-action="reborn"
          data-armed={armedAction === "reborn" || undefined}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            pressArmed("reborn", onReborn);
          }}
        >
          {reborning
            ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" aria-hidden="true" />
            : <RefreshCw className="size-3.5" aria-hidden="true" />}
          <span>{armedAction === "reborn" ? "Confirm" : "Reborn"}</span>
        </button>
      )}
      {canHandoff && (
        <button
          type="button"
          aria-label={`Hand off ${instanceLabel}`}
          disabled={busy}
          className={buttonClass}
          data-action="handoff"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setArmedAction(null);
            event.currentTarget.blur();
            onHandoff?.();
          }}
        >
          <ArrowRightLeft className="size-3.5" aria-hidden="true" />
          <span>Handoff</span>
        </button>
      )}
      <button
        type="button"
        aria-label={armedAction === "stop" ? `Confirm stop ${instanceLabel}` : `Stop ${instanceLabel}`}
        disabled={busy}
        className={buttonClass}
        data-action="stop"
        data-armed={armedAction === "stop" || undefined}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          pressArmed("stop", onStop);
        }}
      >
        {stopping
          ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" aria-hidden="true" />
          : <Trash2 className="size-3.5" aria-hidden="true" />}
        <span>{armedAction === "stop" ? "Confirm" : "Stop"}</span>
      </button>
    </div>
  );
});
