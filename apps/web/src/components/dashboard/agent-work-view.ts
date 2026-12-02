import {
  channelPresenceInstances,
  type FaceOf,
  type LiveChannel,
  type SerializedAgentInstance,
} from "@xmatrix/protocol";
import type { AgentWorkItem } from "./workspace-shell-message-model";
import { agentInstanceUsageLimit } from "./workspace-shell-formatters";
import { agentInstanceDisplayStatus, isChannelResidentPresence } from "./workspace-shell-presence";
import { memberPresence } from "./workspace-shell-recovered";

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

export function agentWorkCanReborn(item: {
  canStop?: boolean;
  face: FaceOf;
  instance: SerializedAgentInstance;
}): boolean {
  if (item.canStop === false || item.face.kind === "system") return false;
  const channelInstanceId = item.instance.channelInstanceId?.trim();
  return Boolean(channelInstanceId && /^[1-9]\d*$/.test(channelInstanceId));
}

/**
 * Number of resident Instances in a Channel currently surfacing a symptom that
 * asks for a person's attention (waiting, runtime issue/notice, wake failure,
 * or hard usage limit). Drives the compact indicator on narrow viewports where
 * Channel details lives behind the header drawer.
 */
export function channelAgentAttentionCount(channel: LiveChannel | null): number {
  if (!channel) return 0;
  let count = 0;
  for (const instance of channelPresenceInstances(channel.presence)) {
    if (!isChannelResidentPresence(instance)) continue;
    const presence = memberPresence(channel, instance.id);
    if (presence.kind !== "agent") continue;
    const usageLimit = agentInstanceUsageLimit(presence, instance);
    const state = instance.runtimeState;
    if (
      state?.issue ||
      state?.notice ||
      state?.waiting ||
      instance.rest === "wake_failed" ||
      usageLimit?.severity === "limit"
    ) {
      count += 1;
    }
  }
  return count;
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
