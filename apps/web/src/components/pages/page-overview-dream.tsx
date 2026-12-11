"use client";

import { SPACE_DREAM_CHANNEL_CREATED_BY, type ChannelSnapshot, type LiveChannel } from "@xmatrix/protocol";
import { Loader2, MoonStar, Sparkles } from "lucide-react";

import { channelHasActiveWorkingAgent } from "@/components/dashboard/flow-sidebar-model";
import { useRealtimeChannelValue } from "@/components/dashboard/realtime-channels";
import { actionClass } from "@/components/ui/action-tone";
import { cn } from "@/lib/utils";

/** True when a Flow channel is a Space's reusable Memory Dream Flow. */
export function isSpaceDreamChannel(
  channel: { readonly metadata?: Record<string, unknown> | null } | null | undefined,
): boolean {
  return channel?.metadata?.createdBy === SPACE_DREAM_CHANNEL_CREATED_BY;
}

/** Finds the Space's reusable Memory Dream Flow from the currently loaded channel list. */
export function findSpaceDreamChannel(
  channels: readonly ChannelSnapshot[] | undefined,
  spaceId: string | null,
): ChannelSnapshot | null {
  if (!channels || !spaceId) return null;
  return channels.find((channel) => channel.spaceId === spaceId && isSpaceDreamChannel(channel)) ?? null;
}

function selectDreamChannelWorking(channel: LiveChannel | null): boolean {
  return Boolean(channel && channelHasActiveWorkingAgent(channel));
}

/**
 * Memory header entry button for Space-level Memory Dream: sits directly inside
 * the Memory section header (desktop sidebar & mobile Memory tab) and opens the
 * Space's reusable Memory Dream Flow directly without any cold-start polling.
 */
export function MemoryDreamHeaderButton({
  spaceId,
  channels,
  selectedChannelId,
  opening = false,
  compact = false,
  onOpen,
}: {
  spaceId: string | null;
  channels: readonly ChannelSnapshot[];
  selectedChannelId?: string | null;
  opening?: boolean;
  compact?: boolean;
  onOpen: () => void;
}) {
  const dreamChannel = findSpaceDreamChannel(channels, spaceId);
  const working = useRealtimeChannelValue(dreamChannel, selectDreamChannelWorking);
  const active = Boolean(dreamChannel && selectedChannelId && selectedChannelId === dreamChannel.id);
  const running = opening || working;
  const label = running ? "Memory Dream running" : "Memory Dream";

  return (
    <button
      type="button"
      data-testid="memory-dream-entry"
      data-active={active ? "true" : "false"}
      aria-pressed={active}
      aria-label={label}
      title={label}
      disabled={opening || !spaceId}
      onClick={onOpen}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 border-0! [box-shadow:none]! backdrop-blur-none! transition-colors before:content-none! after:content-none! disabled:opacity-60",
        compact
          ? "h-[22px] rounded-[5px] px-1.5 text-[11.5px] font-semibold"
          : "h-7 -my-1 rounded-[6px] px-2 text-[12.5px] font-semibold",
        active
          ? "bg-foreground/[0.11]! text-[var(--app-panel-ink,var(--foreground))]!"
          : "bg-transparent! text-[var(--app-panel-ink-muted,var(--muted-foreground))]! hover:bg-foreground/[0.06]! hover:text-[var(--app-panel-ink,var(--foreground))]!",
      )}
    >
      {running ? (
        <Loader2 className={cn(compact ? "size-3" : "size-3.5", "shrink-0 animate-spin")} aria-hidden="true" />
      ) : (
        <MoonStar className={cn(compact ? "size-3" : "size-3.5", "shrink-0")} aria-hidden="true" />
      )}
      <span>{running ? "Dreaming" : "Dream"}</span>
    </button>
  );
}

/**
 * In-Flow trigger button rendered in the header of a Space's reusable
 * Memory Dream Flow so people can kick off a new Dream pass in place.
 */
export function DreamFlowRunButton({
  channel,
  triggering = false,
  variant = "header",
  onRun,
}: {
  channel: ChannelSnapshot;
  triggering?: boolean;
  variant?: "header" | "mobile-topbar";
  onRun: () => void;
}) {
  const working = useRealtimeChannelValue(channel, selectDreamChannelWorking);
  const running = triggering || working;
  const label = running ? "Memory Dream running" : "Run Memory Dream now";

  if (variant === "mobile-topbar") {
    return (
      <button
        type="button"
        data-testid="dream-flow-run-button"
        data-running={running ? "true" : "false"}
        disabled={running}
        title={label}
        aria-label={label}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onRun();
        }}
        className={cn(
          "app-mobile-dream-button relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full transition-colors disabled:pointer-events-none md:hidden",
          running
            ? "[--mobile-bar-btn-bg:color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_34%,var(--app-panel-paper,oklch(0.976_0.005_85)))] bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_34%,var(--app-panel-paper,oklch(0.976_0.005_85)))] text-foreground"
            : "text-muted-foreground hover:bg-card/10 hover:text-foreground",
        )}
      >
        {running ? (
          <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
        ) : (
          <Sparkles className="size-4 shrink-0" aria-hidden="true" />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      data-testid="dream-flow-run-button"
      data-running={running ? "true" : "false"}
      disabled={running}
      title={label}
      aria-label={label}
      onClick={onRun}
      className={cn(
        actionClass({ variant: "primary", size: "sm" }),
        "h-7.5 shrink-0 gap-1.5 px-2.5 text-[12.5px]",
      )}
    >
      {running ? (
        <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden="true" />
      ) : (
        <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{running ? "Dreaming…" : "Dream now"}</span>
    </button>
  );
}
