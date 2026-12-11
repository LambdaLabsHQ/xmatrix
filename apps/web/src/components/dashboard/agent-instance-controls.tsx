"use client";

import { memo, useEffect, useRef, useState } from "react";
import { ArrowRightLeft, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { cn } from "@/lib/utils";
import { AGENT_WORK_ACTION_CLASS } from "./agent-work-intent";
import type { HandoffActionResult, HandoffSuccessorOption } from "./handoff-candidates";
import { HandoffTargetPicker } from "./handoff-target-picker";
import { listenForOverlayDismissal } from "./use-overlay-dismiss";

export type AgentInstanceControlsProps = Readonly<{
  instanceLabel: string;
  canStop: boolean;
  canReborn: boolean;
  stopping: boolean;
  reborning: boolean;
  onStop: () => void;
  onReborn: () => void;
  onHandoff?: (successorAgent: string) => Promise<HandoffActionResult> | HandoffActionResult | void;
  handoffOptions?: readonly HandoffSuccessorOption[];
  compact?: boolean;
  className?: string;
}>;

const DEFAULT_HANDOFF_OPTIONS: readonly HandoffSuccessorOption[] = [
  { agent: "auto", label: "Auto", detail: "Best available" },
];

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
  handoffOptions,
  compact = false,
  className,
}: AgentInstanceControlsProps) {
  const [armedAction, setArmedAction] = useState<"reborn" | "stop" | null>(null);
  const [handoffOpen, setHandoffOpen] = useState(false);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const busy = stopping || reborning;
  const canHandoff = canReborn && Boolean(onHandoff);

  useEffect(() => {
    if (!armedAction && !handoffOpen) return;
    return listenForOverlayDismissal((event) => {
      if (!(event.target instanceof Node && toolbarRef.current?.contains(event.target))) {
        setArmedAction(null);
        setHandoffOpen(false);
      }
    }, () => {
      setArmedAction(null);
      setHandoffOpen(false);
    });
  }, [armedAction, handoffOpen]);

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
      className={cn("relative inline-flex flex-wrap items-center gap-0.5", className)}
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
            setHandoffOpen(false);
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
          aria-expanded={handoffOpen}
          disabled={busy}
          className={buttonClass}
          data-action="handoff"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setArmedAction(null);
            setHandoffOpen((open) => !open);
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
          setHandoffOpen(false);
          pressArmed("stop", onStop);
        }}
      >
        {stopping
          ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" aria-hidden="true" />
          : <Trash2 className="size-3.5" aria-hidden="true" />}
        <span>{armedAction === "stop" ? "Confirm" : "Stop"}</span>
      </button>
      {handoffOpen && onHandoff && (
        <div className="absolute right-0 top-full z-[var(--z-popover,60)] mt-1.5 w-64">
          <PaperPopover role="dialog" aria-label={`Hand off ${instanceLabel}`} className="p-2.5 text-left text-xs">
            <HandoffTargetPicker
              sourceLabel={instanceLabel}
              options={handoffOptions && handoffOptions.length > 0 ? handoffOptions : DEFAULT_HANDOFF_OPTIONS}
              onBack={() => setHandoffOpen(false)}
              onHandoff={onHandoff}
              onComplete={() => setHandoffOpen(false)}
            />
          </PaperPopover>
        </div>
      )}
    </div>
  );
});
