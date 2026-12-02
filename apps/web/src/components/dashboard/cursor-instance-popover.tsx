"use client";

import { memo, useContext, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Activity, ArrowRightLeft, AtSign, PauseCircle, Square } from "lucide-react";
import type { FaceOf } from "@xmatrix/protocol";
import { channelPresenceInstances } from "@xmatrix/protocol";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { Face } from "./face";
import { LiveWorkControlsContext } from "./live-work-mark";
import { useRealtimeChannel } from "./realtime-channels";
import { listenForOverlayDismissal } from "./use-overlay-dismiss";

export interface CursorInstanceDetails {
  readonly instanceId: string;
  readonly name: string;
  readonly face: FaceOf;
  readonly status?: string;
  readonly statusText?: string;
  readonly machine?: string;
  readonly model?: string;
  readonly effort?: string;
  readonly gitBranch?: string;
  readonly goal?: string;
}

const POPOVER_WIDTH = 272;
const EDGE = 8;
const ACTION_BUTTON_CLASS =
  "inline-flex h-7 items-center gap-1 rounded-[7px] bg-foreground/[0.05] px-2 text-[11.5px] font-medium text-foreground hover:bg-foreground/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Compact instance-details popover opened when clicking an Agent's inline
 * collaborative cursor flag/avatar (active or parked/idle).
 */
export const CursorInstancePopover = memo(function CursorInstancePopover({
  channelId,
  point,
  details,
  onClose,
  onOpenTrace,
  onMention,
  onInterrupt,
  onHandoff,
}: {
  channelId?: string;
  point: { x: number; y: number };
  details: CursorInstanceDetails;
  onClose: () => void;
  onOpenTrace?: () => void;
  onMention?: () => void;
  onInterrupt?: () => void;
  onHandoff?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const controls = useContext(LiveWorkControlsContext);
  const liveChannel = useRealtimeChannel(null, channelId ?? "");
  const liveInstance = channelPresenceInstances(liveChannel?.presence).find(
    (inst) => inst.id === details.instanceId,
  );
  const [stopArmed, setStopArmed] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const height = ref.current?.offsetHeight ?? 140;
    const left = Math.max(EDGE, Math.min(point.x, window.innerWidth - POPOVER_WIDTH - EDGE));
    const below = point.y + 8 + height + EDGE <= window.innerHeight;
    setPosition({ left, top: below ? point.y + 8 : Math.max(EDGE, point.y - height - 8) });
  }, [point.x, point.y]);

  useLayoutEffect(() => {
    const stopDismiss = listenForOverlayDismissal((event) => {
      if (event.target instanceof Node && ref.current?.contains(event.target)) return;
      onClose();
    }, onClose);
    const onScroll = (event: Event) => {
      if (event.target instanceof Node && ref.current?.contains(event.target)) return;
      onClose();
    };
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", onClose);
    return () => {
      stopDismiss();
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onClose);
    };
  }, [onClose]);

  if (typeof document === "undefined") return null;

  const status = liveInstance?.status ?? details.status;
  const isBusy = status === "busy" || status === "waiting";
  const statusLine = details.statusText || (status === "busy" ? "Working" : status === "waiting" ? "Waiting" : "Idle");
  const machine = liveInstance?.hostname || liveInstance?.hostName || liveInstance?.machineId || details.machine;
  const model = liveInstance?.model || details.model;
  const effort = liveInstance?.effort || details.effort;
  const gitBranch = liveInstance?.gitBranch || details.gitBranch;
  const goal = liveInstance?.goal?.objective || details.goal;
  const metaPills = [machine, model, effort, gitBranch].filter(
    (entry): entry is string => Boolean(entry && entry.trim()),
  );
  const canStop = Boolean(controls && details.instanceId);

  return createPortal(
    <div
      ref={ref}
      data-testid="cursor-instance-popover"
      data-cursor-instance={details.instanceId}
      className="fixed z-[var(--z-popover,60)]"
      style={{
        left: position?.left ?? point.x,
        top: position?.top ?? point.y,
        width: POPOVER_WIDTH,
        visibility: position ? "visible" : "hidden",
      }}
    >
      <PaperPopover role="dialog" aria-label={`Details for ${details.name}`} className="space-y-2.5 p-3 text-left text-xs">
        <div className="flex items-center gap-2">
          <Face of={details.face} size="sm" shape="circle" showKindBadge={false} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-foreground">{details.name}</p>
            <p className="truncate text-[11px] text-muted-foreground">{statusLine}</p>
          </div>
        </div>

        {goal && (
          <p className="line-clamp-2 rounded-[7px] bg-foreground/[0.04] px-2 py-1 text-[11px] leading-4 text-foreground/85">
            {goal}
          </p>
        )}

        {metaPills.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {metaPills.map((pill) => (
              <span
                key={pill}
                className="max-w-full truncate rounded-full bg-foreground/[0.06] px-2 py-0.5 text-[10.5px] text-muted-foreground"
                title={pill}
              >
                {pill}
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {onOpenTrace && (
            <button type="button" className={ACTION_BUTTON_CLASS} onClick={() => { onClose(); onOpenTrace(); }}>
              <Activity className="size-3" aria-hidden="true" />
              <span>Trace</span>
            </button>
          )}
          {onMention && (
            <button type="button" className={ACTION_BUTTON_CLASS} onClick={() => { onClose(); onMention(); }}>
              <AtSign className="size-3" aria-hidden="true" />
              <span>Mention</span>
            </button>
          )}
          {isBusy && onInterrupt && (
            <button type="button" className={ACTION_BUTTON_CLASS} onClick={() => { onClose(); onInterrupt(); }}>
              <PauseCircle className="size-3" aria-hidden="true" />
              <span>Interrupt</span>
            </button>
          )}
          {onHandoff && (
            <button type="button" className={ACTION_BUTTON_CLASS} onClick={() => { onClose(); onHandoff(); }}>
              <ArrowRightLeft className="size-3" aria-hidden="true" />
              <span>Handoff</span>
            </button>
          )}
          {canStop && (
            <button
              type="button"
              className={ACTION_BUTTON_CLASS}
              onClick={() => {
                if (!stopArmed) {
                  setStopArmed(true);
                  return;
                }
                onClose();
                controls?.stop(details.instanceId);
              }}
            >
              <Square className="size-3" aria-hidden="true" />
              <span>{stopArmed ? "Confirm stop" : "Stop"}</span>
            </button>
          )}
        </div>
      </PaperPopover>
    </div>,
    document.body,
  );
});
