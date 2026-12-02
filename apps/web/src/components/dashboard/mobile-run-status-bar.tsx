"use client";

import { memo, useMemo } from "react";
import { ChevronRight } from "lucide-react";
import type { ChannelSnapshot } from "@xmatrix/protocol";
import { useAnimationActivity } from "@/components/ui/decoration-animation";
import { statusInkClass } from "@/components/ui/status-tone";
import { cn } from "@/lib/utils";
import { agentWaitingSubject, useNow } from "./agent-work-intent";
import { Face } from "./face";
import { formatMobileRunAction, summarizeMobileRuns, type MobileRunAgentMeta } from "./mobile-run-status";
import { useRealtimeChannel } from "./realtime-channels";
import { useWorkingCursors } from "./use-working-cursor";
import { formatWorkingCursorElapsed } from "./working-cursor-state";
import { channelOnlineAgentAvatarItems, formatMember, memberPresence } from "./workspace-shell-recovered";

function parseTimestampMs(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * Single-line sticky Run status bar for narrow/mobile screens (`< xl`, where the desktop
 * right rail is not shown).
 *
 * - Returns `null` when idle (0 active/waiting runs) so the document stays clean paper.
 * - Highlights runs waiting specifically on the viewing person in warm brass priority tone.
 * - Tapping opens the full-screen Runs view sharing `ChannelDetailsAgents` + `WorkingCursorRow`.
 */
export const MobileRunStatusBar = memo(function MobileRunStatusBar({
  channel: catalogChannel,
  currentUserId,
  onOpenRuns,
}: {
  channel: ChannelSnapshot | null;
  currentUserId?: string | null;
  onOpenRuns: () => void;
}) {
  const channel = useRealtimeChannel(catalogChannel);
  const workingCursors = useWorkingCursors();
  const animationsActive = useAnimationActivity();

  const agents = useMemo<MobileRunAgentMeta[]>(() => {
    if (!channel) return [];
    return channelOnlineAgentAvatarItems(channel).map((item) => {
      const baseName = formatMember(channel, item.member);
      const presence = memberPresence(channel, item.member);
      const waiting = item.instance.runtimeState?.waiting;
      return {
        instanceId: item.instance.id,
        name: item.instance.channelInstanceId ? `${baseName}:${item.instance.channelInstanceId}` : baseName,
        face: {
          kind: "agent" as const,
          name: baseName,
          harness: presence.kind === "agent" ? (presence.registration?.harness ?? null) : null,
          id: item.instance.id,
        },
        status: item.instance.status,
        waitingSummary: waiting ? agentWaitingSubject(waiting).word : undefined,
        startedAtMs: waiting?.sinceMillis ?? parseTimestampMs(item.instance.lastSeenAt ?? item.instance.connectedAt),
      };
    });
  }, [channel]);

  const summary = useMemo(
    () => summarizeMobileRuns({
      records: workingCursors,
      agents,
      currentUserId,
    }),
    [workingCursors, agents, currentUserId],
  );

  const now = useNow(undefined, summary !== null);
  if (!summary) return null;

  const actionText = formatMobileRunAction(summary.leadRecord, currentUserId);
  const elapsedText = formatWorkingCursorElapsed(summary.leadRecord.since, now);

  return (
    <button
      type="button"
      data-testid="mobile-run-status-bar"
      data-attention={summary.attention ? "true" : undefined}
      data-active-runs={summary.totalActive}
      aria-label={`${summary.countPillText}, ${summary.leadName} ${actionText}. Open running agents`}
      onClick={onOpenRuns}
      className={cn(
        "relative z-20 flex min-h-10 w-full shrink-0 items-center gap-2 rounded-none border-y px-[var(--mobile-content-inset,1.75rem)] py-2 text-left shadow-none transition-colors active:opacity-80 md:px-[var(--app-doc-inset,1.25rem)] xl:hidden",
        summary.attention
          ? "border-[oklch(0.42_0.11_66/0.18)] bg-[color-mix(in_oklch,oklch(0.76_0.095_75)_16%,var(--background))]"
          : "border-foreground/[0.08] bg-foreground/[0.035] hover:bg-foreground/[0.055]",
      )}
    >
      <span
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-bold leading-4 tabular-nums",
          summary.attention
            ? cn("bg-current/12", statusInkClass("attention"))
            : "bg-foreground/[0.07] text-foreground",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            summary.attention ? "bg-current" : cn("bg-foreground", animationsActive && "animate-pulse"),
          )}
        />
        <span>{summary.countPillText}</span>
      </span>

      {summary.leadFace && (
        <Face
          of={summary.leadFace}
          size="xs"
          shape="circle"
          glass={false}
          className="shrink-0 rounded-full [&_.identity-avatar-face]:!size-4"
        />
      )}

      <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[12px] leading-tight">
        <span className="shrink-0 font-semibold text-foreground">{summary.leadName}</span>
        <span
          className={cn(
            "min-w-0 flex-1 truncate",
            summary.attention ? cn("font-semibold", statusInkClass("attention")) : "text-muted-foreground",
          )}
        >
          {actionText}
        </span>
      </span>

      <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground/80">
        {elapsedText}
      </span>
      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/70" aria-hidden="true" />
    </button>
  );
});
