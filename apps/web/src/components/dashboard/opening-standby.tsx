"use client";

import { useEffect } from "react";
import {
  FIRST_MESSAGE_LAUNCH_HOLD_LIMIT_MS,
  type AgentInvocationQueryPage,
  type ChannelSnapshot,
  type OnboardingLocale,
  type SpaceStandbyCollaborator,
  type SerializedAgentLaunch,
} from "@xmatrix/protocol";
import { useChannelAgentLaunches } from "./timeline-view-model";
import type { TimelineItem } from "./workspace-shell-message-model";
import { Face } from "./face";
import { cn } from "@/lib/utils";
import { statusChipClass } from "@/components/ui/status-tone";

/** Presentation only. This is the selection sent on create, never a Channel member. */
export interface OpeningStandby {
  readonly collaborator: SpaceStandbyCollaborator;
  readonly locale: OnboardingLocale;
  readonly onFinish: () => void;
}

function openingEnded(page: AgentInvocationQueryPage | undefined, first: TimelineItem | undefined) {
  return Boolean(first?.recalledAt || first?.sendStatus === "failed" || first?.sendStatus === "unconfirmed"
    || page?.rejections?.length
    || page?.launchChoices?.some((choice) => choice.choice?.start === false || choice.failureCode)
    || page?.launches.some((launch) => launch.state === "failed" || launch.state === "cancelled"));
}

/** Share the timeline's viewer-scoped launch evidence. A connected receipt
 * may precede live presence, so keep the name visible until a row can take it. */
export function useCollaboratorLaunches(
  channel: ChannelSnapshot,
  token: string | undefined,
  timeline: TimelineItem[],
  currentUserId: string | undefined,
  opening: OpeningStandby | undefined,
  enabled: boolean,
) {
  // Outside the opening handoff read only bundled evidence. The timeline
  // owns the visible message scope and post-paint reads on channel switches.
  const query = useChannelAgentLaunches(channel, token ?? null, timeline, undefined,
    currentUserId ? `user:${currentUserId}` : null, enabled && Boolean(opening));
  const first = timeline[0];
  const ended = opening && openingEnded(query.data, first);
  const finish = opening?.onFinish;
  const launchState = query.data?.launches[0]?.state;
  useEffect(() => {
    if (!finish) return;
    if (ended) return finish();
    // Bound an unanswered selection, including a single saved character
    // that never becomes a request. A live launch owns its own lifetime.
    if (launchState && launchState !== "connected") return;
    const timer = window.setTimeout(finish, FIRST_MESSAGE_LAUNCH_HOLD_LIMIT_MS);
    return () => window.clearTimeout(timer);
  }, [ended, finish, first?.body, launchState]);
  return { launches: query.data?.launches, standby: ended ? undefined : opening };
}

export function OpeningStandbyRow({ opening, launch, compact = false }: {
  launch?: SerializedAgentLaunch;
  opening: OpeningStandby;
  compact?: boolean;
}) {
  const { collaborator, locale } = opening;
  const zh = locale === "zh";
  const status = launch?.state === "connected" ? (zh ? "已连接" : "Connected")
    : launch ? (zh ? "启动中…" : "Starting…")
    : (zh ? "已选中" : "Selected");
  const name = launch?.targetName || collaborator.agentName;
  const harness = launch ? launch.targetHarness : collaborator.harness;
  const meta = !launch && [collaborator.machineName, collaborator.model].filter(Boolean).join(" · ");
  return (
    <div className={cn("py-1.5 text-[12px]", !compact && "px-1.5")}>
      <div className="flex items-center gap-2">
        <Face of={{ kind: "agent", name, harness, id: launch?.instanceId }} size="xs" className="shrink-0" />
        <span className={cn("min-w-0 truncate font-semibold text-foreground", !compact && "flex-1")}>
          @{name}
        </span>
        <span className={statusChipClass("secondary", "inline-flex shrink-0 text-[11px] font-medium leading-none")}>
          {status}
        </span>
        {compact && meta && <span className="hidden truncate text-muted-foreground sm:inline">· {meta}</span>}
      </div>
      {!compact && meta && <p className="mt-0.5 truncate pl-7 text-[11px] text-muted-foreground">{meta}</p>}
    </div>
  );
}

export function OpeningStandbyBar({ opening, channel, timeline, token, currentUserId, enabled }: {
  opening: OpeningStandby;
  channel: ChannelSnapshot;
  timeline: TimelineItem[];
  token?: string;
  currentUserId: string;
  enabled: boolean;
}) {
  const { standby, launches } = useCollaboratorLaunches(channel, token, timeline, currentUserId, opening, enabled);
  return standby ? <OpeningStandbyRow opening={standby} launch={launches?.[0]} compact /> : null;
}
