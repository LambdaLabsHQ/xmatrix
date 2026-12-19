"use client";

import { presenceDisplayStatus } from "./workspace-shell-presence";
import { memo, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import dynamic from "@/web/dynamic";
import { Activity, ArrowRightLeft, ArrowUpRight, Compass, Cpu, FolderOpen, Loader2, Monitor, MoreHorizontal, Pause, RefreshCw, Square, Users } from "lucide-react";
import {
  AGENT_RUNTIME_TURN_INTERRUPT,
  detailsErrorCodeText,
  failureReasonCopy,
  type AgentRuntimeIssue,
  type AgentRuntimeNotice as RuntimeNotice,
  type AgentRuntimeWaiting,
  type CollaboratorMachineInfo,
  type FaceOf,
  type LiveChannel,
  type ObservabilityEvent,
  type OpaqueFailureReason,
  type SerializedAgentInstance,
  type SerializedAgentLaunch,
  type SerializedSpace,
  type SerializedWorkspace,
} from "@xmatrix/protocol";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { RepoOcticon } from "@/components/ui/octicons";
import { statusInkClass } from "@/components/ui/status-tone";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { PROBLEM_COPY } from "@/lib/problem-copy";
import { cn } from "@/lib/utils";
import { AgentIdentityLabels } from "./agent-identity-labels";
import { buildHandoffSuccessorOptions, type HandoffActionResult, type HandoffSuccessorOption } from "./handoff-candidates";
import { HandoffTargetPicker } from "./handoff-target-picker";
import { ownerHarnessLoginAccount } from "./harness-login-account";
import type { TimelineJumpTarget } from "./use-message-jump";
import { useOwnerMachineDaemons } from "./use-owner-harness-account";
import { agentInstancePendingModelSummary } from "./agent-instance-tag-edits";
import { agentWorkAnchorMessageId, humanWorkAnchorMessageId } from "./agent-rail-helpers";
import {
  buildRailHumanCollaborators,
  partitionRailHumanCollaborators,
  type RailHumanCollaborator,
} from "./channel-collaborators-model";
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

const HarnessQuotaReset = dynamic(() => import("./harness-quota-reset").then((m) => m.HarnessQuotaReset));
import { registrationMachineBusy, registrationMachineName } from "./machine-name-presentation";
import { buildRailAgentQuietMeta, type QuietMetaKind } from "./rail-agent-quiet-meta";
import { OpeningStandbyRow, useCollaboratorLaunches, type OpeningStandby } from "./opening-standby";
import { useInstanceLiveProgress } from "./use-channel-live";
import { useInvocationInspector } from "./invocation-inspector-context";
import { buildLaunchInspectorEntry } from "./mention-invocation-chip";
import { formatInstanceLiveProgress, resolveLivePhaseSince } from "./instance-live-state";
import { useWorkingCursorForAgent, useWorkingCursors } from "./use-working-cursor";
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
  GoalStatusBadge,
  goalStatusBadgeKind,
  memberPresence,
  presenceStatusLabel,
  StatusChipBadge,
} from "./workspace-shell-recovered";

const NO_LAUNCHES: readonly SerializedAgentLaunch[] = [];
const NO_EVENTS: ObservabilityEvent[] = [];
const NO_TIMELINE: TimelineItem[] = [];

type MachineRegistrations = Parameters<typeof registrationMachineName>[0];

const RAIL_CONTROL_BUTTON_CLASS =
  "inline-flex h-9 md:h-6 items-center gap-1 rounded-[6px] bg-foreground/[0.05] px-2.5 md:px-2 text-xs md:text-[11px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.09] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 data-[armed]:bg-destructive/12 data-[armed]:text-destructive";

export type ChannelDetailsAgentControlsProps = {
  openingStandby?: OpeningStandby;
  currentUserId?: string;
  timeline?: TimelineItem[];
  events?: ObservabilityEvent[];
  stoppingAgentInstanceIds?: ReadonlySet<string>;
  reborningAgentInstanceIds?: ReadonlySet<string>;
  onStopAgentInstance?: (agentId: string, instance: SerializedAgentInstance, agentLabel: string) => void;
  onInterruptAgentInstance?: (target: string, instanceId?: string, ordinal?: number) => void;
  onRebornAgentInstance?: (agentId: string, instance: SerializedAgentInstance, agentLabel: string) => void;
  onHandoffAgentInstance?: (
    agentId: string,
    instance: SerializedAgentInstance,
    agentLabel: string,
    successorAgent?: string,
  ) => Promise<HandoffActionResult> | HandoffActionResult | void;
  onRunChannelCommand?: (body: string) => void;
  onPrefillCommand?: (commandPrefix: string) => void;
  onOpenAgentTrace: (target: AgentTraceTarget) => void;
  onJumpToMessage?: (
    messageId: string,
    sequence?: number,
    actorKey?: string,
    target?: TimelineJumpTarget,
  ) => void;
};

export const ChannelDetailsAgents = memo(function ChannelDetailsAgents({
  channel,
  space,
  workspaces,
  registrations,
  openingStandby,
  canEditCollaborators,
  channelCreating,
  token,
  currentUserId,
  timeline = NO_TIMELINE,
  events = NO_EVENTS,
  stoppingAgentInstanceIds = NO_BUSY_INSTANCES,
  reborningAgentInstanceIds = NO_BUSY_INSTANCES,
  onStopAgentInstance,
  onInterruptAgentInstance,
  onRebornAgentInstance,
  onHandoffAgentInstance,
  onRunChannelCommand,
  onOpenAgentTrace,
  onJumpToMessage,
  renderChips,
  inspectedInstanceId,
  onInspectInstance,
}: ChannelDetailsAgentControlsProps & {
  channel: LiveChannel;
  channelCreating?: boolean;
  space: SerializedSpace | null;
  workspaces: SerializedWorkspace[];
  registrations: MachineRegistrations;
  machines?: readonly CollaboratorMachineInfo[];
  canEditCollaborators?: boolean;
  token?: string;
  inspectedInstanceId?: string | null;
  onInspectInstance?: (instanceId: string | null) => void;
  renderChips: (props: {
    instance: SerializedAgentInstance;
    usageLimit?: UsageLimitSummary;
    mention?: string;
    onAfterPrefill?: () => void;
  }) => ReactNode;
}) {
  const [localInspectedId, setLocalInspectedId] = useState<string | null>(null);
  const activeInspectedId = onInspectInstance ? (inspectedInstanceId ?? null) : localInspectedId;
  const setInspectedId = onInspectInstance ?? setLocalInspectedId;
  const { launches = NO_LAUNCHES, standby } = useCollaboratorLaunches(
    channel, token, timeline, currentUserId, openingStandby, Boolean(canEditCollaborators && !channelCreating),
  );
  const inspector = useInvocationInspector();
  const launchByInstanceId = useMemo(() => {
    const map = new Map<string, SerializedAgentLaunch>();
    for (const launch of launches) {
      if (launch.instanceId) {
        const prev = map.get(launch.instanceId);
        if (!prev || Date.parse(launch.updatedAt || launch.createdAt) >= Date.parse(prev.updatedAt || prev.createdAt)) {
          map.set(launch.instanceId, launch);
        }
      }
      if (launch.runId && !map.has(launch.runId)) {
        map.set(launch.runId, launch);
      }
    }
    return map;
  }, [launches]);
  const workingCursors = useWorkingCursors();
  const humanCollaborators = useMemo(
    () => buildRailHumanCollaborators({ channel, space, currentUserId, workingCursors }),
    [channel, currentUserId, space, workingCursors],
  );
  const { activeHumans, inactiveHumans } = useMemo(
    () => partitionRailHumanCollaborators(humanCollaborators),
    [humanCollaborators],
  );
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

  const hasOwnAgent = useMemo(
    () => Boolean(currentUserId && agentItems.some((item) => {
      const presence = memberPresence(channel, item.member);
      return presence.kind === "agent" && presence.registration?.ownerUserId === currentUserId;
    })),
    [agentItems, channel, currentUserId],
  );
  const ownerDaemons = useOwnerMachineDaemons(hasOwnAgent, token, currentUserId);
  const rowActionsRef = useRef<Map<string, RailAgentRowActions>>(new Map());
  rowActionsRef.current.clear();

  if (
    humanCollaborators.length === 0
    && agentItems.length === 0
    && pendingLaunches.length === 0 && !standby
  ) return null;

  const builtAgents: Array<{
    key: string;
    props: RailAgentRowProps;
    registration?: { ownerUserId: string; machineId: string; harness: string };
  }> = [];
  for (const item of agentItems) {
    const presence = memberPresence(channel, item.member);
    if (presence.kind !== "agent") continue;
    const registration = presence.registration;
    const label = formatMember(channel, item.member);
    const instance = item.instance;
    const workItem = workByInstanceId.get(instance.id);
    const owner = space?.members.find((member) => member.userId === registration?.ownerUserId);
    const ownerLabel = owner?.name || owner?.email || registration?.ownerUserId;
    const machineId = instance.machineId ?? registration?.machineId;
    const accountLabel = registration?.ownerUserId === currentUserId
      ? ownerHarnessLoginAccount(ownerDaemons.data, machineId, registration?.harness, currentUserId)
      : undefined;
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
    const displayStatus = workItem ? agentWorkDisplayStatus(workItem) : presenceDisplayStatus(instance);
    const waiting = displayStatus === "waiting" ? instance.runtimeState?.waiting : undefined;
    const issue = instance.runtimeState?.issue;
    const notice = instance.runtimeState?.notice;
    const wakeFailureReason = instance.rest === "wake_failed" && instance.restReason
      ? instance.restReason
      : undefined;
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
      status: displayStatus,
      activity: presenceStatusLabel(instance),
      gitBranch: instance.gitBranch,
      runtimeState: instance.runtimeState,
      usage: instance.usage,
    };
    const anchorMessageId = agentWorkAnchorMessageId(timeline, instance.id);
    const controlLabel = instance.label || displayLabel;
    const stopping = stoppingAgentInstanceIds.has(instance.id);
    const reborning = reborningAgentInstanceIds.has(instance.id);
    const rowIntentSince = workItem ? intentSince.get(workItem.key) : undefined;
    const rowIntentStale = displayStatus === "busy" && Boolean(workItem?.intent)
      && rowIntentSince !== undefined && Math.max(0, now - rowIntentSince) >= INTENT_STALE_MS;
    const isExpanded = activeInspectedId === instance.id;
    const rowNow = waiting || issue || notice || rowIntentStale || isExpanded ? now : 0;

    const matchedLaunch = launchByInstanceId.get(instance.id);

    rowActionsRef.current.set(instance.id, {
      renderChips: (onAfterPrefill) => renderChips({ instance, usageLimit, mention, onAfterPrefill }),
      onToggleExpand: () => setInspectedId(activeInspectedId === instance.id ? null : instance.id),
      onExpand: () => setInspectedId(instance.id),
      onCollapse: () => setInspectedId(null),
      onOpenTrace: () => onOpenAgentTrace(traceTarget),
      onOpenSummon: matchedLaunch && inspector?.available
        ? () => inspector.open(buildLaunchInspectorEntry({
            launch: matchedLaunch,
            boundOrdinal: instance.channelInstanceId,
          }))
        : undefined,
      onInterrupt:
        onInterruptAgentInstance && mention
          ? () => {
              const rawOrd = instance.channelInstanceId?.trim();
              const ordinal = rawOrd && /^[1-9]\d*$/u.test(rawOrd) ? Number(rawOrd) : undefined;
              onInterruptAgentInstance(mention, instance.id, ordinal);
            }
          : undefined,
      onStop: onStopAgentInstance ? () => onStopAgentInstance(item.member, instance, label) : undefined,
      onReborn: onRebornAgentInstance ? () => onRebornAgentInstance(item.member, instance, label) : undefined,
      onHandoff: onHandoffAgentInstance
        ? (successorAgent) => onHandoffAgentInstance(item.member, instance, label, successorAgent)
        : undefined,
      handoffOptions: buildHandoffSuccessorOptions(registrations, {
        harness: registration?.harness,
        machineId,
        ownerUserId: registration?.ownerUserId,
      }),
    });

    builtAgents.push({
      key: item.key,
      registration,
      props: {
        face: { kind: "agent", name: label, harness: registration?.harness ?? null, id: instance.id },
        instance,
        displayLabel,
        controlLabel,
        presenceLabel: waiting ? "Waiting" : agentInstancePresenceLabel(instance, usageLimit),
        presenceTitle: usageLimit?.severity === "limit"
          ? usageLimit.title
          : waiting ? "Waiting" : agentInstancePresenceLabel(instance, usageLimit),
        displayStatus,
        waiting,
        issue,
        notice,
        wakeFailureReason,
        intent: workItem?.intent,
        intentSince: rowIntentSince,
        now: rowNow,
        usageLimit,
        ownerLabel,
        accountLabel,
        machineLabel,
        machineBusy,
        machineTarget,
        workspaceTag,
        mention,
        rowActionsRef,
        anchorMessageId,
        currentUserId,
        canStop: workItem ? workItem.canStop !== false : true,
        canReborn,
        stopping,
        reborning,
        hasInterrupt: Boolean(onInterruptAgentInstance && mention),
        hasStop: Boolean(onStopAgentInstance),
        hasReborn: Boolean(onRebornAgentInstance),
        hasHandoff: Boolean(onHandoffAgentInstance),
        hasSummon: Boolean(matchedLaunch && inspector?.available),
        expanded: isExpanded,
        token,
        registration,
        registrations,
        onJumpToMessage,
        onRunCommand: onRunChannelCommand,
      },
    });
  }

  return (
    <DetailBlock
      title="Collaborators"
      icon={<Users className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />}
    >
      <div className="space-y-0.5">
        {activeHumans.map((human) => (
          <RailHumanRow
            key={human.key}
            human={human}
            anchorMessageId={humanWorkAnchorMessageId(timeline, human.userId)}
            currentUserId={currentUserId}
            onJumpToMessage={onJumpToMessage}
          />
        ))}
        {standby && builtAgents.length === 0 && pendingLaunches.length === 0 && (
          <OpeningStandbyRow opening={standby} launch={launches[0]} />
        )}
        {builtAgents.map((entry) => (
          <RailAgentRow key={entry.key} {...entry.props} />
        ))}
        {pendingLaunches.map((item) => {
          const pendingLaunch = launchByInstanceId.get(item.instance.id);
          return (
            <PendingLaunchRow
              key={item.key}
              item={item}
              onOpenDetails={() => {
                if (pendingLaunch && inspector?.available) {
                  inspector.open(buildLaunchInspectorEntry({ launch: pendingLaunch }));
                  return;
                }
                onOpenAgentTrace(item.target);
              }}
            />
          );
        })}
        {inactiveHumans.map((human) => (
          <RailHumanRow
            key={human.key}
            human={human}
            anchorMessageId={humanWorkAnchorMessageId(timeline, human.userId)}
            currentUserId={currentUserId}
            onJumpToMessage={onJumpToMessage}
          />
        ))}
      </div>
    </DetailBlock>
  );
});

const RailHumanRow = memo(function RailHumanRow({
  human,
  anchorMessageId,
  currentUserId,
  onJumpToMessage,
}: {
  human: RailHumanCollaborator;
  anchorMessageId?: string;
  currentUserId?: string;
  onJumpToMessage?: (messageId: string, sequence?: number, actorKey?: string) => void;
}) {
  const liveNow = useNow(1000, Boolean(human.workingCursor));
  const effectiveAnchorMessageId = human.workingCursor?.blockId ?? anchorMessageId;
  const canLocate = Boolean(effectiveAnchorMessageId && onJumpToMessage);
  const titleBase = `${human.displayName}${human.isSelf ? " (you)" : ""}${human.statusLabel ? ` · ${human.statusLabel}` : ""}`;
  const dimmed = !human.active && human.avatarStatus === "offline";

  if (human.workingCursor) {
    return (
      <div className="relative w-full" data-rail-human={human.userId} data-rail-collaborator="human">
        <WorkingCursorRow
          record={effectiveAnchorMessageId && !human.workingCursor.blockId
            ? { ...human.workingCursor, blockId: effectiveAnchorMessageId }
            : human.workingCursor}
          label={human.displayName}
          showName
          leading={<Face of={human.face} status="online" size="xs" className="shrink-0" />}
          now={liveNow}
          currentUserId={currentUserId}
          onJump={onJumpToMessage}
        />
      </div>
    );
  }

  const content = (
    <>
      <Face of={human.face} status={human.avatarStatus} size="xs" className="shrink-0" />
      <span
        className={cn(
          "shrink-0 whitespace-nowrap text-[12px] font-semibold leading-tight",
          dimmed ? "text-muted-foreground" : "text-foreground",
        )}
      >
        {human.displayName}
      </span>
      {human.statusLabel && (
        <span className="min-w-0 flex-1 truncate text-[12px] leading-tight text-muted-foreground">
          {human.statusLabel}
        </span>
      )}
    </>
  );

  return (
    <div
      className="relative w-full"
      data-rail-human={human.userId}
      data-rail-collaborator="human"
    >
      {canLocate ? (
        <div className="group flex h-10 w-full max-w-full min-w-0 items-center gap-1.5 overflow-hidden rounded-lg px-1.5 transition-colors hover:bg-foreground/[0.04]">
          <button
            type="button"
            onClick={() => onJumpToMessage?.(effectiveAnchorMessageId!, undefined, `user:${human.userId}`)}
            title={`${titleBase}（点击定位到对应块）`}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left focus-visible:outline-2 focus-visible:outline-primary"
          >
            {content}
          </button>
        </div>
      ) : (
        <div
          title={titleBase}
          className="flex h-10 w-full max-w-full min-w-0 items-center gap-1.5 overflow-hidden rounded-lg px-1.5"
        >
          {content}
        </div>
      )}
    </div>
  );
});

const PendingLaunchRow = memo(function PendingLaunchRow({
  item,
  onOpenDetails,
}: {
  item: AgentWorkItem;
  onOpenDetails: () => void;
}) {
  const displayStatus = agentWorkDisplayStatus(item);
  return (
    <div className="flex h-10 w-full min-w-0 items-center rounded-lg px-1.5 transition-colors hover:bg-foreground/[0.04]">
      <button
        type="button"
        title={`Open @${item.agentLabel} summon details`}
        aria-label={`Open @${item.agentLabel} summon details`}
        onClick={onOpenDetails}
        className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-primary"
      >
        <Face of={item.face} status={displayStatus} size="xs" className="shrink-0" />
        <span className="shrink-0 truncate text-[12px] font-semibold text-foreground">@{item.agentLabel}</span>
        <span className={cn(
          "min-w-0 flex-1 truncate text-[12px]",
          displayStatus === "offline" ? "text-destructive" : "text-muted-foreground",
        )}>
          {item.activity || item.label || presenceStatusLabel({ status: displayStatus })}
        </span>
      </button>
    </div>
  );
});

type RailAgentRowActions = {
  renderChips: (onAfterPrefill: () => void) => ReactNode;
  onToggleExpand: () => void;
  onExpand: () => void;
  onCollapse: () => void;
  onOpenTrace: () => void;
  onOpenSummon?: () => void;
  onInterrupt?: () => void;
  onStop?: () => void;
  onReborn?: () => void;
  onHandoff?: (successorAgent: string) => Promise<HandoffActionResult> | HandoffActionResult | void;
  handoffOptions: readonly HandoffSuccessorOption[];
};

type RailAgentRowProps = {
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
  wakeFailureReason?: OpaqueFailureReason;
  intent?: string;
  intentSince?: number;
  now: number;
  usageLimit?: UsageLimitSummary;
  ownerLabel?: string;
  accountLabel?: string;
  machineLabel: string;
  machineBusy?: ReturnType<typeof registrationMachineBusy>;
  machineTarget?: { machineId: string; ownerUserId?: string };
  workspaceTag?: ReturnType<typeof channelAgentInstanceWorkspaceTag>;
  mention?: string;
  rowActionsRef: RefObject<Map<string, RailAgentRowActions>>;
  anchorMessageId?: string;
  currentUserId?: string;
  canStop: boolean;
  canReborn: boolean;
  stopping: boolean;
  reborning: boolean;
  hasInterrupt: boolean;
  hasStop: boolean;
  hasReborn: boolean;
  hasHandoff: boolean;
  hasSummon: boolean;
  expanded: boolean;
  token?: string;
  registration?: { ownerUserId: string; machineId: string; harness: string };
  registrations: MachineRegistrations;
  onJumpToMessage?: (messageId: string, sequence?: number, actorKey?: string) => void;
  onRunCommand?: (body: string) => void;
};

function shallowEqualObject(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const aRec = a as Record<string, unknown>;
  const bRec = b as Record<string, unknown>;
  const keys = Object.keys(aRec);
  if (keys.length !== Object.keys(bRec).length) return false;
  for (const key of keys) {
    if (!Object.is(aRec[key], bRec[key])) return false;
  }
  return true;
}

function sameOptionalJson(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

function areRailAgentRowPropsEqual(prev: RailAgentRowProps, next: RailAgentRowProps): boolean {
  if (
    prev.displayLabel !== next.displayLabel
    || prev.controlLabel !== next.controlLabel
    || prev.presenceLabel !== next.presenceLabel
    || prev.presenceTitle !== next.presenceTitle
    || prev.displayStatus !== next.displayStatus
    || prev.intent !== next.intent
    || prev.intentSince !== next.intentSince
    || prev.now !== next.now
    || prev.ownerLabel !== next.ownerLabel
    || prev.accountLabel !== next.accountLabel
    || prev.machineLabel !== next.machineLabel
    || prev.mention !== next.mention
    || prev.anchorMessageId !== next.anchorMessageId
    || prev.currentUserId !== next.currentUserId
    || prev.canStop !== next.canStop
    || prev.canReborn !== next.canReborn
    || prev.stopping !== next.stopping
    || prev.reborning !== next.reborning
    || prev.hasInterrupt !== next.hasInterrupt
    || prev.hasStop !== next.hasStop
    || prev.hasReborn !== next.hasReborn
    || prev.hasHandoff !== next.hasHandoff
    || prev.hasSummon !== next.hasSummon
    || prev.expanded !== next.expanded
    || prev.onJumpToMessage !== next.onJumpToMessage
    || prev.onRunCommand !== next.onRunCommand
    || prev.rowActionsRef !== next.rowActionsRef
  ) return false;
  if (
    next.expanded && (
      prev.token !== next.token
      || prev.registrations !== next.registrations
      || !shallowEqualObject(prev.registration, next.registration)
    )
  ) return false;
  if (
    prev.instance.id !== next.instance.id
    || prev.instance.status !== next.instance.status
    || prev.instance.model !== next.instance.model
    || prev.instance.pendingModel !== next.instance.pendingModel
    || prev.instance.effort !== next.instance.effort
    || prev.instance.gitBranch !== next.instance.gitBranch
    || prev.instance.machineId !== next.instance.machineId
    || prev.instance.rest !== next.instance.rest
    || prev.instance.restReason !== next.instance.restReason
    || (prev.instance.capabilities?.length ?? -1) !== (next.instance.capabilities?.length ?? -1)
    || Boolean(prev.instance.capabilities?.includes(AGENT_RUNTIME_TURN_INTERRUPT))
      !== Boolean(next.instance.capabilities?.includes(AGENT_RUNTIME_TURN_INTERRUPT))
  ) return false;
  return (
    shallowEqualObject(prev.face, next.face)
    && shallowEqualObject(prev.machineTarget, next.machineTarget)
    && shallowEqualObject(prev.machineBusy, next.machineBusy)
    && shallowEqualObject(prev.workspaceTag, next.workspaceTag)
    && shallowEqualObject(prev.usageLimit, next.usageLimit)
    && shallowEqualObject(prev.instance.goal, next.instance.goal)
    && sameOptionalJson(prev.instance.statusChips, next.instance.statusChips)
    && sameOptionalJson(prev.instance.usage, next.instance.usage)
    && sameOptionalJson(prev.waiting, next.waiting)
    && sameOptionalJson(prev.issue, next.issue)
    && sameOptionalJson(prev.notice, next.notice)
    && sameOptionalJson(prev.wakeFailureReason, next.wakeFailureReason)
  );
}

const QUIET_META_ICON: Record<QuietMetaKind, typeof Cpu> = {
  model: Cpu,
  machine: Monitor,
  repo: RepoOcticon as unknown as typeof Cpu,
  workspace: FolderOpen,
};

function useRailAgentLiveMetrics({
  instanceId,
  displayStatus,
  waiting,
  intent,
  intentSince,
  now,
  anchorMessageId,
  hasJump,
}: {
  instanceId: string;
  displayStatus: string;
  waiting?: AgentRuntimeWaiting;
  intent?: string;
  intentSince?: number;
  now: number;
  anchorMessageId?: string;
  hasJump: boolean;
}) {
  const liveProgress = useInstanceLiveProgress(instanceId);
  const workingCursor = useWorkingCursorForAgent(instanceId);
  const liveNow = useNow(1000, Boolean(liveProgress || workingCursor));
  const liveStep = formatInstanceLiveProgress(liveProgress);
  const livePhaseSince = resolveLivePhaseSince(liveProgress, workingCursor);
  const liveElapsed = livePhaseSince !== undefined ? workElapsed(liveNow - livePhaseSince) : "";
  const waitingSubject = waiting ? agentWaitingSubject(waiting) : undefined;
  const waitingElapsed = waiting ? Math.max(0, now - waiting.sinceMillis) : 0;
  const waitingStale = Boolean(waiting) && waitingElapsed >= WAITING_STALE_MS;
  const quietFor = intentSince === undefined ? 0 : Math.max(0, now - intentSince);
  const intentStale = displayStatus === "busy" && Boolean(intent) && quietFor >= INTENT_STALE_MS;
  const effectiveAnchorMessageId = workingCursor?.blockId ?? liveProgress?.anchorMessageId ?? anchorMessageId;
  const canLocate = Boolean(effectiveAnchorMessageId && hasJump);
  return {
    workingCursor,
    liveNow,
    liveStep,
    liveElapsed,
    waitingSubject,
    waitingElapsed,
    waitingStale,
    quietFor,
    intentStale,
    effectiveAnchorMessageId,
    canLocate,
  };
}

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
  accountLabel,
  machineLabel,
  machineBusy,
  machineTarget,
  workspaceTag,
  mention,
  rowActionsRef,
  anchorMessageId,
  currentUserId,
  canStop,
  canReborn,
  stopping,
  reborning,
  hasInterrupt,
  hasStop,
  hasReborn,
  hasHandoff,
  hasSummon,
  expanded,
  token,
  registration,
  registrations,
  onJumpToMessage,
  onRunCommand,
}: RailAgentRowProps) {
  const onToggleExpand = () => rowActionsRef.current.get(instance.id)?.onToggleExpand();
  const onExpand = () => rowActionsRef.current.get(instance.id)?.onExpand();
  const onCollapse = () => rowActionsRef.current.get(instance.id)?.onCollapse();
  const onOpenTrace = () => rowActionsRef.current.get(instance.id)?.onOpenTrace();
  const onStop = hasStop ? () => rowActionsRef.current.get(instance.id)?.onStop?.() : undefined;
  const locale = useReaderLocale();
  const wakeFailure = wakeFailureReason ? failureReasonCopy(wakeFailureReason, locale) : undefined;
  const rowRef = useRef<HTMLDivElement | null>(null);
  const [inlineStopArmed, setInlineStopArmed] = useState(false);

  useEffect(() => {
    if (!inlineStopArmed) return;
    return listenForOverlayDismissal(
      (event) => {
        if (!(event.target instanceof Node && rowRef.current?.contains(event.target))) {
          setInlineStopArmed(false);
        }
      },
      () => setInlineStopArmed(false),
    );
  }, [inlineStopArmed]);

  const controlsBusy = stopping || reborning;
  const liveMetrics = useRailAgentLiveMetrics({
    instanceId: instance.id,
    displayStatus,
    waiting,
    intent,
    intentSince,
    now,
    anchorMessageId,
    hasJump: Boolean(onJumpToMessage),
  });
  const {
    workingCursor,
    liveNow,
    liveStep,
    liveElapsed,
    waitingSubject,
    waitingElapsed,
    waitingStale,
    intentStale,
    effectiveAnchorMessageId,
    canLocate,
  } = liveMetrics;
  const handleRowClick = () => {
    if (inlineStopArmed) setInlineStopArmed(false);
    if (effectiveAnchorMessageId && onJumpToMessage) {
      onJumpToMessage(effectiveAnchorMessageId, undefined, `agent:${instance.id}`);
      return;
    }
    onToggleExpand();
  };

  // Single deduplicated status phrase & elapsed time for the resting row.
  const compactAction = waiting && waitingSubject
    ? waitingSubject.word
    : liveStep
      ? liveStep
      : intent
        ? intent
        : presenceLabel;
  const compactElapsed = waiting
    ? elapsedLabel(waitingElapsed)
    : liveElapsed || "";

  const showStop = !expanded && canStop && Boolean(onStop);
  const pendingModelSummary = agentInstancePendingModelSummary(instance);
  const quietMeta = useMemo(
    () => buildRailAgentQuietMeta({
      instance,
      machineLabel,
      machineBusy,
      machineTarget,
      workspaceTag,
      usageLimit,
    }),
    [instance, machineLabel, machineBusy, machineTarget, workspaceTag, usageLimit],
  );
  const showActiveGoal = goalStatusBadgeKind(instance.goal) === "active";
  const hasQuietMeta = !expanded && (showActiveGoal || quietMeta.items.length > 0 || quietMeta.exceptionChip !== null);
  const triggerInlineStop = () => {
    if (!onStop || controlsBusy) return;
    if (!inlineStopArmed) {
      setInlineStopArmed(true);
      return;
    }
    setInlineStopArmed(false);
    onStop();
  };
  void onRunCommand;
  const pendingModelBadge = pendingModelSummary ? (
    mention ? (
      <button
        type="button"
        data-testid="rail-agent-pending-model"
        data-pending-model={instance.pendingModel}
        title={`下一轮起用 ${pendingModelSummary.pending}（点击查看或切换模型）`}
        onClick={(event) => {
          event.stopPropagation();
          onExpand();
        }}
        className={cn(
          "max-w-[9rem] shrink-0 truncate rounded px-1 py-0.5 text-[10.5px] font-medium hover:bg-foreground/[0.06] focus-visible:outline-2 focus-visible:outline-primary",
          statusInkClass("attention"),
        )}
      >
        {pendingModelSummary.label}
      </button>
    ) : (
      <span
        data-testid="rail-agent-pending-model"
        data-pending-model={instance.pendingModel}
        title={`下一轮起用 ${pendingModelSummary.pending}`}
        className={cn("max-w-[9rem] shrink-0 truncate text-[10.5px] font-medium", statusInkClass("attention"))}
      >
        {pendingModelSummary.label}
      </span>
    )
  ) : null;
  const inlineStopButton = showStop ? (
    <button
      type="button"
      disabled={controlsBusy}
      title={inlineStopArmed ? `再次点击确认停止 ${controlLabel}` : `停止 ${controlLabel}`}
      aria-label={inlineStopArmed ? `Confirm stop ${controlLabel}` : `Stop ${controlLabel}`}
      data-testid="rail-agent-stop-button"
      data-rail-agent-stop={instance.id}
      data-armed={inlineStopArmed || undefined}
      onClick={(event) => {
        event.stopPropagation();
        triggerInlineStop();
      }}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (!next || event.currentTarget.contains(next)) return;
        if (inlineStopArmed) setInlineStopArmed(false);
      }}
      className={cn(
        "hidden h-6 shrink-0 items-center justify-center rounded-md transition-all focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40",
        inlineStopArmed
          ? "gap-1 bg-destructive/12 px-1.5 text-[11px] font-medium text-destructive hover:bg-destructive/18"
          : "w-6 text-muted-foreground/85 hover:bg-destructive/10 hover:text-destructive",
        inlineStopArmed || stopping
          ? "[@media(hover:hover)]:inline-flex [@media(hover:hover)]:opacity-100"
          : "[@media(hover:hover)]:inline-flex [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100",
      )}
    >
      {stopping
        ? <AnimatedIcon icon={Loader2} className="size-3 animate-spin" aria-hidden="true" />
        : <Square className="size-2.5 fill-current" aria-hidden="true" />}
      {inlineStopArmed && !stopping && <span>Confirm</span>}
    </button>
  ) : null;
  const avatarButton = (
    <button
      type="button"
      title={`Open ${displayLabel} instance details`}
      aria-label={`Open ${displayLabel} instance details`}
      data-rail-agent-avatar={instance.id}
      onClick={(event) => {
        event.stopPropagation();
        if (inlineStopArmed) setInlineStopArmed(false);
        onOpenTrace();
      }}
      className="app-detail-agent-avatar-button inline-flex min-h-[26px] shrink-0 items-center justify-center rounded-full! border-0! bg-transparent! p-0! [box-shadow:none]! backdrop-filter-none! transform-none! before:content-none! after:content-none! focus-visible:outline-2! focus-visible:outline-offset-2 focus-visible:outline-[color-mix(in_oklch,var(--ring)_52%,transparent)]!"
    >
      <Face of={face} status={displayStatus} size="xs" />
    </button>
  );
  const detailsButton = (
    <button
      type="button"
      title={expanded ? `Collapse details for ${controlLabel}` : `Details and controls for ${controlLabel}`}
      aria-label={`Details and controls for ${controlLabel}`}
      aria-expanded={expanded}
      data-rail-agent-details-trigger={instance.id}
      onClick={(event) => {
        event.stopPropagation();
        if (inlineStopArmed) setInlineStopArmed(false);
        onToggleExpand();
      }}
      className={cn(
        "inline-flex size-[36px] md:size-6 shrink-0 items-center justify-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-primary",
        expanded
          ? "bg-foreground/[0.08] text-foreground hover:bg-foreground/[0.12]"
          : "text-muted-foreground/80 hover:bg-foreground/[0.08] hover:text-foreground",
      )}
    >
      <MoreHorizontal className="size-3.5" aria-hidden="true" />
    </button>
  );
  const rowTrailing = (
    <span className="inline-flex shrink-0 items-center gap-0.5">
      {pendingModelBadge}
      {inlineStopButton}
      {detailsButton}
    </span>
  );

  return (
    <div
      ref={rowRef}
      className={cn(
        "group relative w-full transition-colors",
        expanded
          ? "rounded-[10px] bg-foreground/[0.035]"
          : "rounded-lg hover:bg-foreground/[0.04]",
      )}
      data-rail-agent={instance.id}
      data-rail-agent-compact={!expanded ? "true" : undefined}
      data-rail-agent-expanded={expanded ? "true" : undefined}
      data-rail-agent-popover={expanded ? instance.id : undefined}
    >
      {workingCursor && !(waiting && workingCursor.verb === "idle") ? (
        <WorkingCursorRow
          record={effectiveAnchorMessageId && !workingCursor.blockId
            ? { ...workingCursor, blockId: effectiveAnchorMessageId }
            : workingCursor}
          label={displayLabel}
          showName
          leading={avatarButton}
          now={liveNow}
          currentUserId={currentUserId}
          onJump={onJumpToMessage ? (messageId, sequence, actorKey) => {
            if (inlineStopArmed) setInlineStopArmed(false);
            onJumpToMessage(messageId, sequence, actorKey);
          } : undefined}
          onFallbackClick={onToggleExpand}
          trailing={rowTrailing}
          className={cn("hover:bg-transparent", expanded ? "h-10 px-1.5 md:h-9" : hasQuietMeta && "h-8 px-1.5")}
        />
      ) : (
        <div
          className={cn(
            "flex w-full max-w-full min-w-0 items-center gap-1.5 overflow-hidden px-1.5",
            expanded ? "h-10 md:h-9" : hasQuietMeta ? "h-8" : "h-10",
          )}
          data-rail-live-step={liveStep ? "true" : undefined}
        >
          {avatarButton}
          <button
            type="button"
            onClick={handleRowClick}
            title={canLocate ? `${displayLabel} · ${compactAction}（点击定位到对应块）` : `${displayLabel} · ${presenceTitle}`}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left focus-visible:outline-2 focus-visible:outline-primary"
          >
            <span className="shrink-0 whitespace-nowrap text-[12px] font-semibold leading-tight text-foreground">
              {displayLabel}
            </span>
            <span
              className={cn(
                "min-w-0 flex-1 truncate text-[12px] leading-tight",
                usageLimit?.severity === "limit"
                  ? "text-destructive"
                  : waitingStale || intentStale
                    ? statusInkClass("attention")
                    : liveStep
                      ? LIVE_DOING
                      : "text-muted-foreground",
              )}
              title={presenceTitle}
              data-waiting={!expanded ? waiting?.kind : undefined}
            >
              {compactAction}
            </span>
            {compactElapsed && (
              <span className="shrink-0 tabular-nums text-[11px] text-muted-foreground/80">
                {compactElapsed}
              </span>
            )}
          </button>
          {rowTrailing}
        </div>
      )}

      {hasQuietMeta && (
        <div
          data-rail-agent-quiet-meta={instance.id}
          className="flex min-w-0 items-center justify-between gap-1.5 pb-1.5 pl-[28px] pr-1.5 text-[11px] leading-4 text-muted-foreground [&_.app-goal-status-badge]:py-0 [&_.app-goal-status-badge]:text-[11px]"
        >
          {showActiveGoal && <GoalStatusBadge goal={instance.goal} presentation="live" />}
          {/* Keep the goal and alert visible. Hide the quiet items if only an icon fragment would fit. */}
          <div className="@container/quiet flex h-4 min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 overflow-hidden">
            {quietMeta.items.map((item) => {
              const Icon = QUIET_META_ICON[item.kind];
              return (
                <span
                  key={item.kind}
                  data-quiet-meta={item.kind}
                  title={item.title}
                  className="hidden max-w-[min(128px,100%)] shrink-0 items-center gap-1 @min-[3rem]/quiet:inline-flex"
                >
                  <Icon className="size-3 shrink-0 opacity-70" aria-hidden="true" />
                  <span className="truncate">{item.text}</span>
                </span>
              );
            })}
          </div>
          {quietMeta.exceptionChip && (
            <span
              className="min-w-0 max-w-[11rem] [&_[data-machine-load-tag]]:max-w-full [&_.app-status-chip-badge]:max-w-full [&_.app-status-chip-badge]:py-0 [&_.app-status-chip-badge]:text-[11px]"
              data-rail-agent-exception-chip={quietMeta.exceptionChip.id}
            >
              <StatusChipBadge chip={quietMeta.exceptionChip} />
            </span>
          )}
        </div>
      )}

      {!expanded && (issue || notice || wakeFailureReason) && (
        <div className="mt-0.5 space-y-0.5 px-1.5 pb-1">
          {(issue || notice) && (
            <div className="flex flex-wrap items-center gap-1 [&>*]:ml-0">
              <AgentRuntimeNotice issue={issue} notice={notice} now={now} onOpenTrace={onOpenTrace} />
            </div>
          )}
          {wakeFailure && (
            <p className="text-[11px] leading-4 text-destructive" role="note" title={wakeFailure.primary}>
              {wakeFailure.primary}
            </p>
          )}
        </div>
      )}

      {expanded && (
        <RailAgentInlineDetails
          instance={instance}
          controlLabel={controlLabel}
          presenceLabel={presenceLabel}
          displayStatus={displayStatus}
          waiting={waiting}
          issue={issue}
          notice={notice}
          wakeFailureReason={wakeFailureReason}
          intent={intent}
          now={now}
          ownerLabel={ownerLabel}
          accountLabel={accountLabel}
          machineLabel={machineLabel}
          machineBusy={machineBusy}
          machineTarget={machineTarget}
          workspaceTag={workspaceTag}
          rowActionsRef={rowActionsRef}
          currentUserId={currentUserId}
          canStop={canStop}
          canReborn={canReborn}
          stopping={stopping}
          reborning={reborning}
          hasInterrupt={hasInterrupt}
          hasStop={hasStop}
          hasReborn={hasReborn}
          hasHandoff={hasHandoff}
          hasSummon={hasSummon}
          liveMetrics={liveMetrics}
          token={token}
          registration={registration}
          registrations={registrations}
          onJumpToMessage={onJumpToMessage}
          onCollapse={onCollapse}
        />
      )}
    </div>
  );
}, areRailAgentRowPropsEqual);

function RailAgentInlineDetails({
  instance,
  controlLabel,
  presenceLabel,
  displayStatus,
  waiting,
  issue,
  notice,
  wakeFailureReason,
  intent,
  now,
  ownerLabel,
  accountLabel,
  machineLabel,
  machineBusy,
  machineTarget,
  workspaceTag,
  rowActionsRef,
  currentUserId,
  canStop,
  canReborn,
  stopping,
  reborning,
  hasInterrupt,
  hasStop,
  hasReborn,
  hasHandoff,
  hasSummon,
  liveMetrics,
  token,
  registration,
  registrations,
  onJumpToMessage,
  onCollapse,
}: {
  instance: SerializedAgentInstance;
  controlLabel: string;
  presenceLabel: string;
  displayStatus: string;
  waiting?: AgentRuntimeWaiting;
  issue?: AgentRuntimeIssue;
  notice?: RuntimeNotice;
  wakeFailureReason?: OpaqueFailureReason;
  intent?: string;
  now: number;
  ownerLabel?: string;
  accountLabel?: string;
  machineLabel: string;
  machineBusy?: ReturnType<typeof registrationMachineBusy>;
  machineTarget?: { machineId: string; ownerUserId?: string };
  workspaceTag?: ReturnType<typeof channelAgentInstanceWorkspaceTag>;
  rowActionsRef: RefObject<Map<string, RailAgentRowActions>>;
  currentUserId?: string;
  canStop: boolean;
  canReborn: boolean;
  stopping: boolean;
  reborning: boolean;
  hasInterrupt: boolean;
  hasStop: boolean;
  hasReborn: boolean;
  hasHandoff: boolean;
  hasSummon: boolean;
  liveMetrics: ReturnType<typeof useRailAgentLiveMetrics>;
  token?: string;
  registration?: { ownerUserId: string; machineId: string; harness: string };
  registrations: MachineRegistrations;
  onJumpToMessage?: (messageId: string, sequence?: number, actorKey?: string) => void;
  onCollapse: () => void;
}) {
  const onOpenTrace = () => rowActionsRef.current.get(instance.id)?.onOpenTrace();
  const onOpenSummon = hasSummon ? () => rowActionsRef.current.get(instance.id)?.onOpenSummon?.() : undefined;
  const onInterrupt = hasInterrupt ? () => rowActionsRef.current.get(instance.id)?.onInterrupt?.() : undefined;
  const onStop = hasStop ? () => rowActionsRef.current.get(instance.id)?.onStop?.() : undefined;
  const onReborn = hasReborn ? () => rowActionsRef.current.get(instance.id)?.onReborn?.() : undefined;
  const onHandoff = hasHandoff
    ? (successorAgent: string) => rowActionsRef.current.get(instance.id)?.onHandoff?.(successorAgent)
    : undefined;
  const getHandoffOptions = () =>
    rowActionsRef.current.get(instance.id)?.handoffOptions
    ?? [{ agent: "auto", label: "Auto", detail: "Best available" }];
  const renderChips = (onAfterPrefill: () => void) =>
    rowActionsRef.current.get(instance.id)?.renderChips(onAfterPrefill) ?? null;

  const locale = useReaderLocale();
  const wakeFailure = wakeFailureReason ? failureReasonCopy(wakeFailureReason, locale) : undefined;
  const problemCopy = PROBLEM_COPY[locale];
  const [armedAction, setArmedAction] = useState<"reborn" | "stop" | null>(null);
  const [handoffOpen, setHandoffOpen] = useState(false);

  useEffect(() => {
    setArmedAction(null);
    setHandoffOpen(false);
  }, [instance.id]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (typeof document !== "undefined" && document.querySelector("[data-agent-tag-selector-popover]")) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (handoffOpen) {
        setHandoffOpen(false);
        return;
      }
      if (armedAction) {
        setArmedAction(null);
        return;
      }
      rowActionsRef.current.get(instance.id)?.onCollapse();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [armedAction, handoffOpen, instance.id, rowActionsRef]);

  const controlsBusy = stopping || reborning;
  const pressArmed = (action: "reborn" | "stop", run: () => void) => {
    if (armedAction !== action) {
      setArmedAction(action);
      return;
    }
    setArmedAction(null);
    run();
  };

  const {
    workingCursor,
    liveStep,
    waitingSubject,
    waitingElapsed,
    waitingStale,
    quietFor,
    intentStale,
    effectiveAnchorMessageId,
    canLocate,
  } = liveMetrics;
  const isBusy = displayStatus === "busy" || displayStatus === "waiting" || Boolean(workingCursor);
  const capabilitiesReported = Array.isArray(instance.capabilities);
  const supportsInterrupt = !capabilitiesReported || instance.capabilities!.includes(AGENT_RUNTIME_TURN_INTERRUPT);
  const showInterrupt = isBusy && canStop && Boolean(onInterrupt);
  const interruptUnsupportedHint = "需要升级 CLI，或使用停止按钮";

  const triggerInterrupt = () => {
    if (!supportsInterrupt || !onInterrupt) return;
    setArmedAction(null);
    onCollapse();
    onInterrupt();
  };

  const statusDetail = liveStep || (intent && intent !== presenceLabel ? intent : "");
  const matchedRegistration = registration
    ? registrations.find((entry) =>
        entry.key.ownerUserId === registration.ownerUserId &&
        entry.key.machineId === registration.machineId &&
        entry.key.harness === registration.harness)
    : undefined;
  const resetCredits = instance.usage?.quotaAccount?.resetCredits ?? matchedRegistration?.live?.quota?.account?.resetCredits;
  const resetTarget = registration
    ? { machineName: machineLabel ?? matchedRegistration?.machineName, key: registration }
    : undefined;

  return (
    <div
      data-rail-agent-details={instance.id}
      aria-label={`Details for ${controlLabel}`}
      className="space-y-2.5 px-2 pb-2.5 pt-1 text-left text-xs"
    >
      {waiting && waitingSubject && (
        <div
          className={cn(
            "rounded-[8px] bg-foreground/[0.045] px-2.5 py-1.5 text-[11px] leading-4",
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

      {intent && intent !== statusDetail && (
        <p
          className={cn(
            "text-[11px] leading-4 text-muted-foreground",
            intentStale && statusInkClass("attention"),
          )}
          title={intent}
        >
          {intent}
          {intentStale ? ` · unchanged ${elapsedLabel(quietFor)}` : ""}
        </p>
      )}

      {(issue || notice) && (
        <div className="flex flex-wrap items-center gap-1 [&>*]:ml-0">
          <AgentRuntimeNotice issue={issue} notice={notice} now={now} onOpenTrace={onOpenTrace} />
        </div>
      )}

      {wakeFailure && (
        <div className="space-y-1">
          <p className="text-[11px] leading-4 text-destructive" role="note" title={wakeFailure.primary}>
            {wakeFailure.primary}
          </p>
          {(wakeFailure.code || wakeFailure.detail) && (
            <details className="text-[11px] text-muted-foreground [&_summary]:cursor-pointer">
              <summary>{problemCopy.detailsLabel}</summary>
              <div className="mt-1 space-y-0.5 font-mono text-[10.5px] [overflow-wrap:anywhere]">
                {wakeFailure.code && <p>{problemCopy.errorCode(detailsErrorCodeText(wakeFailure.code))}</p>}
                {wakeFailure.detail && <p>{wakeFailure.detail}</p>}
              </div>
            </details>
          )}
        </div>
      )}

      <div className="flex min-w-0 overflow-hidden [&_.app-live-agent-header-chips]:mt-0">
        {renderChips(onCollapse)}
      </div>

      <HarnessQuotaReset
        compact
        target={resetTarget}
        resetCredits={resetCredits}
        now={now}
        token={token}
        userId={currentUserId}
      />

      <AgentIdentityLabels
        owner={ownerLabel}
        account={accountLabel}
        machine={machineLabel}
        machineBusy={machineBusy}
        machineTarget={machineTarget}
        workspace={workspaceTag}
        wrap
      />

      {handoffOpen && canStop && canReborn && onHandoff ? (
        <HandoffTargetPicker
          sourceLabel={controlLabel}
          options={getHandoffOptions()}
          onBack={() => setHandoffOpen(false)}
          onHandoff={onHandoff}
          onComplete={() => {
            setHandoffOpen(false);
            onCollapse();
          }}
        />
      ) : (
        <div
          className="flex flex-wrap items-center gap-1.5 pt-0.5"
          role="toolbar"
          aria-label={`Controls for ${controlLabel}`}
          onBlur={(event) => {
            const next = event.relatedTarget as Node | null;
            if (!next || event.currentTarget.contains(next)) return;
            setArmedAction(null);
          }}
        >
          {canLocate && (
            <button
              type="button"
              aria-label={`Locate ${controlLabel}`}
              data-action="locate"
              className={RAIL_CONTROL_BUTTON_CLASS}
              onClick={() => {
                onCollapse();
                onJumpToMessage?.(effectiveAnchorMessageId!, undefined, `agent:${instance.id}`);
              }}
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
                setHandoffOpen(true);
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
          {showInterrupt && (
            <button
              type="button"
              aria-label={supportsInterrupt
                ? `Interrupt ${controlLabel}`
                : `Interrupt ${controlLabel} unavailable: ${interruptUnsupportedHint}`}
              title={supportsInterrupt ? `中断 ${controlLabel} 当前轮` : interruptUnsupportedHint}
              disabled={!supportsInterrupt || controlsBusy}
              data-action="interrupt"
              data-interrupt-unsupported={!supportsInterrupt ? "true" : undefined}
              className={RAIL_CONTROL_BUTTON_CLASS}
              onClick={triggerInterrupt}
            >
              <Pause className="size-3" aria-hidden="true" />
              <span>Interrupt</span>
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
                : <Square className="size-2.5 fill-current" aria-hidden="true" />}
              <span>{armedAction === "stop" ? "Confirm" : "Stop"}</span>
            </button>
          )}
          {onOpenSummon && (
            <button
              type="button"
              onClick={() => {
                onCollapse();
                onOpenSummon();
              }}
              className={RAIL_CONTROL_BUTTON_CLASS}
              aria-label={`Open summon details for ${controlLabel}`}
            >
              <Compass className="size-3" aria-hidden="true" />
              <span>{locale === "zh" ? "召唤" : "Summon"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onCollapse();
              onOpenTrace();
            }}
            className={RAIL_CONTROL_BUTTON_CLASS}
            aria-label={`Open trace for ${controlLabel}`}
          >
            <Activity className="size-3" aria-hidden="true" />
            <span>Trace</span>
          </button>
        </div>
      )}
    </div>
  );
}
