import {
  reduceChannelPresence, sameAgentRegistration,
  withRegistrationQuota,
  type AgentCapabilitySummary,
  type AgentRegistrationKey,
  type AgentRegistrationSummary,
  type LlmUsage,
  type LiveChannel,
} from "@xmatrix/protocol";
import { sameValue } from "../../lib/same-value";

export interface AgentRegistrationCatalogSnapshot {
  capabilities: AgentCapabilitySummary[];
  registrations: AgentRegistrationSummary[];
}

/**
 * Computes the tightest remaining quota percentage (0-100) from a provider
 * `LlmUsage` reading pushed over WebSocket, matching the catalog's `quota` view.
 */
function remainingPercentFromUsage(quota: LlmUsage): number | undefined {
  if (quota.quotaState === "exhausted") return 0;
  const usages = quota.quotaUsages;
  if (!Array.isArray(usages) || usages.length === 0) return undefined;
  let tightest = 100;
  let found = false;
  for (const item of usages) {
    if (typeof item.percent === "number" && Number.isFinite(item.percent)) {
      const remaining = Math.max(0, Math.min(100, Math.round(100 - item.percent)));
      if (!found || remaining < tightest) tightest = remaining;
      found = true;
    }
  }
  return found ? tightest : undefined;
}

/**
 * Patches the cached `agent-registration-catalog` query in place from a WebSocket
 * `registration_quota` push, eliminating HTTP GET `/agent-registrations` storms
 * while keeping the Agents page live over WebSocket.
 */
export function patchRegistrationCatalogQuota(
  catalog: AgentRegistrationCatalogSnapshot | undefined,
  registration: AgentRegistrationKey,
  quota: LlmUsage,
): { next: AgentRegistrationCatalogSnapshot | undefined; matched: boolean } {
  if (!catalog || !Array.isArray(catalog.registrations)) {
    return { next: catalog, matched: false };
  }
  let matched = false;
  let changed = false;
  const remainingPercent = remainingPercentFromUsage(quota);
  const registrations = catalog.registrations.map((entry) => {
    if (!sameAgentRegistration(entry.key, registration)) return entry;
    matched = true;
    if (!entry.live) return entry;
    if (quota.quotaState === "unknown") {
      if (!entry.live.quota) return entry;
      changed = true;
      const { quota: _removed, ...restLive } = entry.live;
      return { ...entry, live: restLive };
    }
    if (remainingPercent === undefined) return entry;
    const prevQuota = entry.live.quota;
    const observedAt = quota.quotaObservedAt ?? prevQuota?.observedAt ?? new Date().toISOString();
    const expiresAt = prevQuota?.expiresAt ?? observedAt;
    const { account: _prevAccount, ...prevQuotaWithoutAccount } = prevQuota ?? {};
    const nextQuota = {
      ...prevQuotaWithoutAccount,
      remainingPercent,
      observedAt,
      expiresAt,
      ...(quota.quotaAccount ? { account: quota.quotaAccount } : {}),
    };
    if (sameValue(nextQuota, prevQuota)) return entry;
    changed = true;
    return { ...entry, live: { ...entry.live, quota: nextQuota } };
  });
  return {
    next: changed ? { ...catalog, registrations } : catalog,
    matched,
  };
}

/**
 * A registration's new quota reading (the `registration_quota` frame), applied
 * the way a Channel read projects it: every Agent shown under the
 * registration, and each of its Instances, takes the account fields and keeps
 * its own counters. Channels the reading does not change come back as they
 * were, so an unchanged reading renders nothing.
 */
export function patchChannelsRegistrationQuota(
  channels: LiveChannel[],
  registration: AgentRegistrationKey,
  quota: LlmUsage,
  hasInstanceRecords?: (channelId: string) => boolean,
): LiveChannel[] {
  const project = (usage: LlmUsage | undefined) => {
    const next = withRegistrationQuota(usage, quota);
    return sameValue(next, usage) ? usage : next;
  };
  let changed = false;
  const next = channels.map((channel) => {
    let presence = channel.presence;
    if (!presence || hasInstanceRecords?.(channel.id)) return channel;
    for (const instance of presence.instances.values()) {
      if (!instance.registration || !sameAgentRegistration(instance.registration, registration)) continue;
      const usage = project(instance.usage);
      if (!usage || usage === instance.usage) continue;
      presence = reduceChannelPresence(presence, { type: "quota", instanceId: instance.id, usage });
    }
    if (presence === channel.presence) return channel;
    changed = true;
    return { ...channel, presence };
  });
  return changed ? next : channels;
}
