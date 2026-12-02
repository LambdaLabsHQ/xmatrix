"use client";

import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Activity, ArrowRightLeft, ArrowUpRight, Loader2, RefreshCw, Trash2 } from "lucide-react";
import type {
  AgentRuntimeIssue,
  AgentRuntimeNotice as RuntimeNotice,
  AgentRuntimeWaiting,
  FaceOf,
  LiveChannel,
  ObservabilityEvent,
  SerializedAgentInstance,
  SerializedAgentLaunch,
  SerializedSpace,
  SerializedWorkspace,
} from "@xmatrix/protocol";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { statusInkClass } from "@/components/ui/status-tone";
import { cn } from "@/lib/utils";
import { AgentIdentityLabels } from "./agent-identity-labels";
import { agentWorkAnchorMessageId } from "./agent-rail-helpers";
import { AgentRuntimeNotice } from "./agent-runtime-notice";
import {
  agentWaitingPhrase,
  agentWaitingSubject,
  clockLabel,
  elapsedLabel,
  INTENT_STALE_MS,
  useIntentSince,
  useNow,
  WAITING_STALE_MS,
} from "./agent-work-intent";
import { agentWorkCanReborn, agentWorkDisplayStatus, NO_BUSY_INSTANCES } from "./agent-work-view";
import { Face } from "./face";
import { LIVE_DOING, workElapsed } from "./live-work-mark";
import { registrationMachineBusy, registrationMachineName } from "./machine-name-presentation";
import { useChannelAgentLaunches } from "./timeline-view-model";
import { useInstanceLiveProgress } from "./use-channel-live";
import { useWorkingCursorForAgent } from "./use-working-cursor";
import { listenForOverlayDismissal } from "./use-overlay-dismiss";
import { WorkingCursorRow } from "./working-cursor-row";
import { DetailBlock } from "./workspace-admin-views";
import {
  agentInstanceUsageLimit,
  channelAgentInstanceWorkspaceTag,
  type UsageLimitSummary,
} from "./workspace-shell-formatters";
import type { AgentTraceTarget, AgentWorkItem, TimelineItem } from "./workspace-shell-message-model";
import {
  agentInstancePresenceLabel,
  buildAgentWorkItems,
  channelOnlineAgentAvatarItems,
  formatMember,
  memberPresence,
} from "./workspace-shell-recovered";

const NO_LAUNCHES: readonly SerializedAgentLaunch[] = [];
const NO_EVENTS: ObservabilityEvent[] = [];
const NO_TIMELINE: TimelineItem[] = [];

type MachineRegistrations = Parameters<typeof registrationMachineName>[0];

const RAIL_CONTROL_BUTTON_CLASS =
  "inline-flex h-6 items-center gap-1 rounded-[6px] bg-foreground/[0.05] px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.09] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 data-[armed]:bg-destructive/12 data-[armed]:text-destructive";

export type ChannelDetailsAgentControlsProps = {
  currentUserId?: string;
  timeline?: TimelineItem[];
  events?: ObservabilityEvent[];
  stoppingAgentInstanceIds?: ReadonlySet<string>;
  reborningAgentInstanceIds?: ReadonlySet<string>;
  onStopAgentInstance?: (agentId: string, instance: SerializedAgentInstance, agentLabel: string) => void;
  onRebornAgentInstance?: (agentId: string, instance: SerializedAgentInstance, agentLabel: string) => void;
  onHandoffAgentInstance?: (agentId: string, instance: SerializedAgentInstance, agentLabel: string) => void;
  onOpenAgentTrace: (target: AgentTraceTarget) => void;
  onJumpToMessage?: (messageId: string) => void;
};

export const ChannelDetailsAgents = memo(function ChannelDetailsAgents({
  channel,
  space,
  workspaces,
  registrations,
  token,
  currentUserId,
  timeline = NO_TIMELINE,
  events = NO_EVENTS,
  stoppingAgentInstanceIds = NO_BUSY_INSTANCES,
  reborningAgentInstanceIds = NO_BUSY_INSTANCES,
  onStopAgentInstance,
  onRebornAgentInstance,
  onHandoffAgentInstance,
  onOpenAgentTrace,
  onJumpToMessage,
  renderChips,
}: ChannelDetailsAgentControlsProps & {
  channel: LiveChannel;
  space: SerializedSpace | null;
  workspaces: SerializedWorkspace[];
  registrations: MachineRegistrations;
  token?: string;
  renderChips: (props: {
    instance: SerializedAgentInstance;
    usageLimit?: UsageLimitSummary;
    mention?: string;
  }) => ReactNode;
}) {
  const launches = useChannelAgentLaunches(channel, token ?? null, timeline).data?.launches ?? NO_LAUNCHES;
  const agentItems = useMemo(() => channelOnlineAgentAvatarItems(channel), [channel]);
  const workItems = useMemo(() => buildAgentWorkItems(channel, events, launches), [channel, events, launches]);
  const workByInstanceId = useMemo(
    () => new Map(workItems.map((item) => [item.instance.id, item] as const)),
    [workItems],
  );
  const pendingLaunches = useMemo(() => {
    const residentIds = new Set(agentItems.map((item) => item.instance.id));
    return workItems.filter((item) => !residentIds.has(item.instance.id));
  }, [agentItems, workItems]);

  const intentSince = useIntentSince(workItems);
  const needsTick = workItems.some((item) => {
    const status = agentWorkDisplayStatus(item);
    return status === "busy" || status === "waiting"
      || Boolean(item.instance.runtimeState?.waiting)
      || Boolean(item.instance.runtimeState?.issue);
  });
  const now = useNow(undefined, needsTick);

  if (agentItems.length === 0 && pendingLaunches.length === 0) return null;

  return (
    <DetailBlock
      title="Agents"
      icon={<Activity className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />}
    >
      <div className="space-y-2">
        {agentItems.map((item) => {
          const presence = memberPresence(channel, item.member);
          if (presence.kind !== "agent") return null;
          const registration = presence.registration;
          const label = formatMember(channel, item.member);
          const instance = item.instance;
          const workItem = workByInstanceId.get(instance.id);
          const owner = space?.members.find((member) => member.userId === registration?.ownerUserId);
          const ownerLabel = owner?.name || owner?.email || registration?.ownerUserId;
          const machineId = instance.machineId ?? registration?.machineId;
          const machineTarget = machineId ? { machineId, ownerUserId: registration?.ownerUserId } : undefined;
          const machineLabel = registrationMachineName(
            registrations,
            machineId,
            registration?.ownerUserId,
          ) || "Unnamed machine";
          const machineBusy = registrationMachineBusy(
            registrations,
            machineId,
            registration?.ownerUserId,
          );
          const displayLabel = instance.channelInstanceId
            ? `@${label}:${instance.channelInstanceId}`
            : `@${label}`;
          const mention = instance.channelInstanceId ? `@${label}:${instance.channelInstanceId}` : undefined;
          const workspaceTag = channelAgentInstanceWorkspaceTag(instance, workspaces);
          const usageLimit = agentInstanceUsageLimit(presence, instance);
          const displayStatus = workItem ? agentWorkDisplayStatus(workItem) : instance.status;
          const waiting = displayStatus === "waiting" ? instance.runtimeState?.waiting : undefined;
          const issue = instance.runtimeState?.issue;
          const notice = instance.runtimeState?.notice;
          const wakeFailureReason = instance.rest === "wake_failed" ? instance.restReason : undefined;
          const canReborn = workItem ? agentWorkCanReborn(workItem) : Boolean(
            instance.channelInstanceId && /^[1-9]\d*$/.test(instance.channelInstanceId.trim()),
          );
          const traceTarget: AgentTraceTarget = workItem?.target ?? {
            id: item.member,
            instanceId: instance.id,
            instanceIds: [instance.id],
            exactInstanceIds: [instance.id],
            instanceScoped: true,
            channelId: channel.id,
            connectedAt: instance.connectedAt,
            name: label,
            status: instance.status,
            gitBranch: instance.gitBranch,
            runtimeState: instance.runtimeState,
            usage: instance.usage,
          };
          const anchorMessageId = agentWorkAnchorMessageId(timeline, instance.id);
          const controlLabel = instance.label || displayLabel;
          const stopping = stoppingAgentInstanceIds.has(instance.id);
          const reborning = reborningAgentInstanceIds.has(instance.id);

          return (
            <RailAgentRow
              key={item.key}
              face={{ kind: "agent", name: label, harness: registration?.harness ?? null, id: instance.id }}
              instance={instance}
              displayLabel={displayLabel}
              controlLabel={controlLabel}
              presenceLabel={waiting ? "Waiting" : agentInstancePresenceLabel(instance, usageLimit)}
              presenceTitle={usageLimit?.severity === "limit"
                ? usageLimit.title
                : waiting ? "Waiting" : agentInstancePresenceLabel(instance, usageLimit)}
              displayStatus={displayStatus}
              waiting={waiting}
              issue={issue}
              notice={notice}
              wakeFailureReason={wakeFailureReason}
              intent={workItem?.intent}
              intentSince={workItem ? intentSince.get(workItem.key) : undefined}
              now={now}
              usageLimit={usageLimit}
              ownerLabel={ownerLabel}
              machineLabel={machineLabel}
              machineBusy={machineBusy}
              machineTarget={machineTarget}
              workspaceTag={workspaceTag}
              chips={renderChips({ instance, usageLimit, mention })}
              anchorMessageId={anchorMessageId}
              currentUserId={currentUserId}
              canStop={workItem ? workItem.canStop !== false : true}
              canReborn={canReborn}
              stopping={stopping}
              reborning={reborning}
              onOpenTrace={() => onOpenAgentTrace(traceTarget)}
              onJumpToMessage={onJumpToMessage}
              onStop={onStopAgentInstance ? () => onStopAgentInstance(item.member, instance, label) : undefined}
              onReborn={onRebornAgentInstance ? () => onRebornAgentInstance(item.member, instance, label) : undefined}
              onHandoff={onHandoffAgentInstance ? () => onHandoffAgentInstance(item.member, instance, label) : undefined}
            />
          );
        })}
        {pendingLaunches.map((item) => (
          <PendingLaunchRow
            key={item.key}
            item={item}
            onOpenTrace={() => onOpenAgentTrace(item.target)}
          />
        ))}
      </div>
    </DetailBlock>
  );
});

const PendingLaunchRow = memo(function PendingLaunchRow({
  item,
  onOpenTrace,
}: {
  item: AgentWorkItem;
  onOpenTrace: () => void;
}) {
  const displayStatus = agentWorkDisplayStatus(item);
  return (
    <div className="w-full border-t border-border/60 first:border-t-0">
      <div className="flex min-w-0 items-start gap-2.5 px-2 py-2.5 text-left text-sm">
        <button
          type="button"
          title={`Open @${item.agentLabel} instance details`}
          aria-label={`Open @${item.agentLabel} instance details`}
          onClick={onOpenTrace}
          className="app-detail-agent-avatar-button shrink-0 rounded-full"
        >
          <Face of={item.face} status={displayStatus} size="sm" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 truncate text-sm font-semibold leading-5 text-foreground">@{item.agentLabel}</p>
            <span className={cn(
              "shrink-0 pt-0.5 text-[11px] font-medium leading-4",
              displayStatus === "offline" ? "text-destructive" : "text-muted-foreground",
            )}>
              {item.activity || displayStatus}
            </span>
          </div>
          {item.label && (
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{item.label}</p>
          )}
        </div>
      </div>
    </div>
  );
});

const RailAgentRow = memo(function RailAgentRow({
  face,
  instance,
  displayLabel,
  controlLabel,
  presenceLabel,
  presenceTitle,
  displayStatus,
  waiting,
  issue,
  notice,
  wakeFailureReason,
  intent,
  intentSince,
  now,
  usageLimit,
  ownerLabel,
  machineLabel,
  machineBusy,
  machineTarget,
  workspaceTag,
  chips,
  anchorMessageId,
  currentUserId,
  canStop,
  canReborn,
  stopping,
  reborning,
  onOpenTrace,
  onJumpToMessage,
  onStop,
  onReborn,
  onHandoff,
}: {
  face: FaceOf;
  instance: SerializedAgentInstance;
  displayLabel: string;
  controlLabel: string;
  presenceLabel: string;
  presenceTitle: string;
  displayStatus: string;
  waiting?: AgentRuntimeWaiting;
  issue?: AgentRuntimeIssue;
  notice?: RuntimeNotice;
  wakeFailureReason?: string;
  intent?: string;
  intentSince?: number;
  now: number;
  usageLimit?: UsageLimitSummary;
  ownerLabel?: string;
  machineLabel: string;
  machineBusy?: ReturnType<typeof registrationMachineBusy>;
  machineTarget?: { machineId: string; ownerUserId?: string };
  workspaceTag?: ReturnType<typeof channelAgentInstanceWorkspaceTag>;
  chips: ReactNode;
  anchorMessageId?: string;
  currentUserId?: string;
  canStop: boolean;
  canReborn: boolean;
  stopping: boolean;
  reborning: boolean;
  onOpenTrace: () => void;
  onJumpToMessage?: (messageId: string) => void;
  onStop?: () => void;
  onReborn?: () => void;
  onHandoff?: () => void;
}) {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const [armedAction, setArmedAction] = useState<"reborn" | "stop" | null>(null);
  const liveProgress = useInstanceLiveProgress(instance.id);
  const workingCursor = useWorkingCursorForAgent(instance.id);
  const liveNow = useNow(1000, Boolean(liveProgress || workingCursor));

  useEffect(() => {
    if (!armedAction) return;
    return listenForOverlayDismissal(
      (event) => {
        if (!(event.target instanceof Node && rowRef.current?.contains(event.target))) {
          setArmedAction(null);
        }
      },
      () => setArmedAction(null),
    );
  }, [armedAction]);

  const controlsBusy = stopping || reborning;
  const pressArmed = (action: "reborn" | "stop", run: () => void) => {
    if (armedAction !== action) {
      setArmedAction(action);
      return;
    }
    setArmedAction(null);
    run();
  };

  const liveStep = liveProgress
    ? (liveProgress.detail ? `${liveProgress.label} · ${liveProgress.detail}` : liveProgress.label)
    : undefined;
  const liveTally = liveProgress
    ? [
        workElapsed(liveNow - liveProgress.since),
        liveProgress.actions > 0
          ? `${liveProgress.actions} ${liveProgress.actions === 1 ? "action" : "actions"}`
          : "",
      ].filter(Boolean).join(" · ")
    : "";

  const waitingSubject = waiting ? agentWaitingSubject(waiting) : undefined;
  const waitingElapsed = waiting ? Math.max(0, now - waiting.sinceMillis) : 0;
  const waitingStale = Boolean(waiting) && waitingElapsed >= WAITING_STALE_MS;

  const quietFor = intentSince === undefined ? 0 : Math.max(0, now - intentSince);
  const intentStale = displayStatus === "busy" && Boolean(intent) && quietFor >= INTENT_STALE_MS;

  const effectiveAnchorMessageId = workingCursor?.blockId ?? liveProgress?.anchorMessageId ?? anchorMessageId;
  const canLocate = Boolean(effectiveAnchorMessageId && onJumpToMessage);
  const handleLocateOrTrace = () => {
    if (effectiveAnchorMessageId && onJumpToMessage) {
      onJumpToMessage(effectiveAnchorMessageId);
      return;
    }
    onOpenTrace();
  };

  const showControls = canStop && Boolean(onStop || (canReborn && (onReborn || onHandoff)));

  return (
    <div ref={rowRef} className="w-full border-t border-border/60 first:border-t-0" data-rail-agent={instance.id}>
      <div className="flex w-full items-start gap-2">
        <div className="flex min-w-0 flex-1 items-start gap-2.5 px-2 py-2.5 text-left text-sm">
          <button
            type="button"
            title={`Open ${displayLabel} instance details`}
            aria-label={`Open ${displayLabel} instance details`}
            onClick={onOpenTrace}
            className="app-detail-agent-avatar-button shrink-0 rounded-full"
          >
            <Face of={face} status={displayStatus} size="sm" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 shrink-0 whitespace-nowrap text-sm font-semibold leading-5 text-foreground">{displayLabel}</p>
              <span
                className={cn(
                  "w-16 shrink-0 pt-0.5 text-left text-[11px] font-medium leading-4",
                  usageLimit?.severity === "limit"
                    ? "text-destructive"
                    : waitingStale
                      ? statusInkClass("attention")
                      : "capitalize text-muted-foreground",
                )}
                title={presenceTitle}
              >
                {presenceLabel}
              </span>
            </div>

            {workingCursor ? (
              <div className="mt-1" data-rail-live-step>
                <WorkingCursorRow
                  record={effectiveAnchorMessageId && !workingCursor.blockId
                    ? { ...workingCursor, blockId: effectiveAnchorMessageId }
                    : workingCursor}
                  label={controlLabel}
                  showName={false}
                  now={liveNow}
                  currentUserId={currentUserId}
                  onJump={onJumpToMessage}
                  className="px-1.5 py-1"
                />
              </div>
            ) : liveStep ? (
              <button
                type="button"
                onClick={handleLocateOrTrace}
                title={canLocate ? `${liveStep} — Jump to work` : `${liveStep} — Open Trace`}
                className="mt-1 flex w-full min-w-0 items-center gap-1.5 rounded-md px-1 py-0.5 text-left hover:bg-foreground/5"
                data-rail-live-step
              >
                <span className={cn("min-w-0 flex-1 truncate text-[12px] leading-4", LIVE_DOING)}>
                  {liveStep}
                </span>
                {liveTally && (
                  <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">{liveTally}</span>
                )}
                {canLocate && (
                  <ArrowUpRight className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
              </button>
            ) : null}

            {waiting && waitingSubject && (
              <div
                className={cn(
                  "mt-1 rounded-[8px] bg-foreground/[0.045] px-2 py-1 text-[11px] leading-4",
                  waitingStale && statusInkClass("attention"),
                )}
                data-waiting={waiting.kind}
                role="status"
                aria-label={agentWaitingPhrase(waiting, now)}
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <waitingSubject.icon className="size-3 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate font-medium" title={waitingSubject.word}>
                    {waitingSubject.word}
                  </span>
                  <span
                    className="shrink-0 tabular-nums text-muted-foreground"
                    title={`since ${clockLabel(waiting.sinceMillis)}`}
                  >
                    {elapsedLabel(waitingElapsed)}
                  </span>
                </div>
                {waiting.details?.slice(0, 2).map((detail, index) => (
                  <p key={index} className="mt-0.5 truncate text-[11px] text-muted-foreground" title={detail}>
                    {detail}
                  </p>
                ))}
              </div>
            )}

            {(issue || notice) && (
              <div className="mt-1 flex flex-wrap items-center gap-1 [&>*]:ml-0">
                <AgentRuntimeNotice issue={issue} notice={notice} now={now} onOpenTrace={onOpenTrace} />
              </div>
            )}

            {wakeFailureReason && (
              <p className="mt-1 text-[11px] leading-4 text-destructive" role="note">
                {wakeFailureReason}
              </p>
            )}

            {intent && !liveStep && !waiting && (
              <p
                className={cn(
                  "mt-1 truncate text-[11px] leading-4 text-muted-foreground",
                  intentStale && statusInkClass("attention"),
                )}
                title={intent}
              >
                {intent}
                {intentStale ? ` · unchanged ${elapsedLabel(quietFor)}` : ""}
              </p>
            )}

            <AgentIdentityLabels
              owner={ownerLabel}
              machine={machineLabel}
              machineBusy={machineBusy}
              machineTarget={machineTarget}
              workspace={workspaceTag}
              wrap
            />

            <div className="mt-0.5 flex min-w-0 overflow-hidden">{chips}</div>

            {(showControls || (canLocate && !liveStep)) && (
              <div
                className="mt-2 flex flex-wrap items-center gap-1"
                role="toolbar"
                aria-label={`Controls for ${controlLabel}`}
                onBlur={(event) => {
                  const next = event.relatedTarget as Node | null;
                  // On iOS Safari / WKWebView, tapping an armed button blurs
                  // focus with relatedTarget === null before click fires;
                  // outside taps and Escape are already handled by
                  // listenForOverlayDismissal above.
                  if (!next || event.currentTarget.contains(next)) return;
                  setArmedAction(null);
                }}
              >
                {canLocate && !liveStep && (
                  <button
                    type="button"
                    aria-label={`Locate ${controlLabel}`}
                    data-action="locate"
                    className={RAIL_CONTROL_BUTTON_CLASS}
                    onClick={() => onJumpToMessage?.(effectiveAnchorMessageId!)}
                  >
                    <ArrowUpRight className="size-3" aria-hidden="true" />
                    <span>Locate</span>
                  </button>
                )}
                {canStop && canReborn && onHandoff && (
                  <button
                    type="button"
                    aria-label={`Hand off ${controlLabel}`}
                    disabled={controlsBusy}
                    data-action="handoff"
                    className={RAIL_CONTROL_BUTTON_CLASS}
                    onClick={() => {
                      setArmedAction(null);
                      onHandoff();
                    }}
                  >
                    <ArrowRightLeft className="size-3" aria-hidden="true" />
                    <span>Handoff</span>
                  </button>
                )}
                {canStop && canReborn && onReborn && (
                  <button
                    type="button"
                    aria-label={armedAction === "reborn" ? `Confirm reborn ${controlLabel}` : `Reborn ${controlLabel}`}
                    disabled={controlsBusy}
                    data-action="reborn"
                    data-armed={armedAction === "reborn" || undefined}
                    className={RAIL_CONTROL_BUTTON_CLASS}
                    onClick={() => pressArmed("reborn", onReborn)}
                  >
                    {reborning
                      ? <AnimatedIcon icon={Loader2} className="size-3 animate-spin" aria-hidden="true" />
                      : <RefreshCw className="size-3" aria-hidden="true" />}
                    <span>{armedAction === "reborn" ? "Confirm" : "Reborn"}</span>
                  </button>
                )}
                {canStop && onStop && (
                  <button
                    type="button"
                    aria-label={armedAction === "stop" ? `Confirm stop ${controlLabel}` : `Stop ${controlLabel}`}
                    disabled={controlsBusy}
                    data-action="stop"
                    data-armed={armedAction === "stop" || undefined}
                    className={RAIL_CONTROL_BUTTON_CLASS}
                    onClick={() => pressArmed("stop", onStop)}
                  >
                    {stopping
                      ? <AnimatedIcon icon={Loader2} className="size-3 animate-spin" aria-hidden="true" />
                      : <Trash2 className="size-3" aria-hidden="true" />}
                    <span>{armedAction === "stop" ? "Confirm" : "Stop"}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
