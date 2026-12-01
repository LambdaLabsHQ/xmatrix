import type { AgentRuntimeIssue, AgentRuntimeNotice, AgentRuntimeWaiting, LiveChannel, FaceOf } from "@xmatrix/protocol";
import { agentInstanceBranchLabel, type AgentWorkItem } from "./workspace-shell-message-model";
import { agentInstanceDisplayStatus, presenceStatusLabel } from "./workspace-shell-presence";
import type { UsageLimitSummary } from "./workspace-shell-domain-types";
import { shareByKey } from "../../lib/same-value";

/** Display data only. Actions must resolve the full current item by key. */
export type AgentWorkView = Readonly<{
  key: string;
  agentId: string;
  instanceId: string;
  label: string;
  instanceLabel?: string;
  agentLabel: string;
  face: FaceOf;
  displayStatus: string;
  intent?: string;
  waiting?: AgentRuntimeWaiting;
  issue?: AgentRuntimeIssue;
  notice?: AgentRuntimeNotice;
  usageLimit?: Pick<UsageLimitSummary, "label" | "severity" | "title">;
  branchLabel: string;
  statusLabel?: string;
  wakeFailureReason?: string;
  canStop: boolean;
  canReborn: boolean;
}>;

export function agentWorkDisplayStatus(item: AgentWorkItem): string {
  return agentInstanceDisplayStatus({
    agentId: item.agentId,
    events: item.latestEvent ? [item.latestEvent] : [],
    instance: item.instance,
    fallbackStatus: item.status,
    name: item.agentLabel,
    activity: item.activity,
  });
}

export function agentWorkCanReborn(item: AgentWorkItem): boolean {
  if (item.canStop === false || item.face.kind === "system") return false;
  const channelInstanceId = item.instance.channelInstanceId?.trim();
  return Boolean(channelInstanceId && /^[1-9]\d*$/.test(channelInstanceId));
}

function project(item: AgentWorkItem): AgentWorkView {
  const displayStatus = agentWorkDisplayStatus(item);
  const waiting = displayStatus === "waiting" ? item.instance.runtimeState?.waiting : undefined;
  // Only what the dock shows: a view is kept while it says the same, so a
  // field nothing draws would redraw it each time the field moved.
  const limit = item.usageLimit;
  return {
    key: item.key, agentId: item.agentId, instanceId: item.instance.id,
    label: item.label, instanceLabel: item.instance.label, agentLabel: item.agentLabel,
    face: item.face,
    displayStatus, intent: item.intent, waiting,
    issue: item.instance.runtimeState?.issue, notice: item.instance.runtimeState?.notice,
    usageLimit: limit && { label: limit.label, severity: limit.severity, title: limit.title },
    branchLabel: agentInstanceBranchLabel(item.instance),
    statusLabel: waiting ? undefined : presenceStatusLabel({
      status: displayStatus, activity: displayStatus === "busy" ? undefined : item.activity,
    }),
    wakeFailureReason: item.instance.rest === "wake_failed" ? item.instance.restReason : undefined,
    canStop: item.canStop !== false, canReborn: agentWorkCanReborn(item),
  };
}

/** A cache of presentation, never an authority for live interactions. Derive
 * full work first so trace phases, quota resets and launch expiry still apply. */
export function createAgentWorkSelection(build: (channel: LiveChannel | null) => AgentWorkItem[],
  initialViews: readonly AgentWorkView[] = []) {
  let source: LiveChannel | null | undefined;
  let views = initialViews;
  return (channel: LiveChannel | null): readonly AgentWorkView[] => {
    if (source === channel) return views;
    source = channel;
    views = shareByKey(views, build(channel).map(project), view => view.key);
    return views;
  };
}

/**
 * Whether the dock still holds an Instance once the timeline draws its work.
 * The dock keeps only what asks for a person: an Instance waiting, in trouble,
 * near its limit, starting or gone. One at work whose step the timeline shows
 * (`timelineLive`) is left to its row there, and one at rest to its messages.
 */
export function dockHoldsWork(item: AgentWorkView, timelineLive: ReadonlySet<string>): boolean {
  if (item.waiting || item.issue || item.notice || item.usageLimit || item.wakeFailureReason) return true;
  if (item.displayStatus === "idle") return false;
  if (item.displayStatus === "busy") return !timelineLive.has(item.instanceId);
  return true;
}

/** No Instance has a lifecycle request (stop, reborn, handoff) being sent. */
export const NO_BUSY_INSTANCES: ReadonlySet<string> = new Set();

/**
 * The Instances whose lifecycle request is being sent, with one added or
 * removed. Each request is tracked by its own Instance, so sending one never
 * holds back another Instance's controls. Unchanged membership keeps the set.
 */
export function withBusyInstance(
  busy: ReadonlySet<string>,
  instanceId: string,
  sending: boolean,
): ReadonlySet<string> {
  if (busy.has(instanceId) === sending) return busy;
  const next = new Set(busy);
  if (sending) next.add(instanceId);
  else next.delete(instanceId);
  return next.size === 0 ? NO_BUSY_INSTANCES : next;
}
