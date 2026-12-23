import {
  ROUTING_QUOTA_MAX_AGE_MS,
  hasProviderQuotaReading,
  mergeUsageAttributes,
  quotaAccountBalance,
  reduceChannelPresence,
  sameAgentRegistration,
  usageWithoutQuota,
  withRegistrationQuota,
  type AgentCapabilitySummary,
  type AgentRegistrationKey,
  type AgentRegistrationLiveState,
  type AgentRegistrationSummary,
  type LlmQuotaUsage,
  type LlmUsage,
  type LiveChannel,
  type RoutingQuotaWindow,
} from "@xmatrix/protocol";
import { sameValue } from "../../lib/same-value";

export interface AgentRegistrationCatalogSnapshot {
  capabilities: AgentCapabilitySummary[];
  registrations: AgentRegistrationSummary[];
}

function windowsFromUsage(quota: LlmUsage): RoutingQuotaWindow[] {
  const result: RoutingQuotaWindow[] = [];
  const push = (items: readonly LlmQuotaUsage[] | undefined, scoped: boolean) => {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      if (typeof item.percent !== "number" || !Number.isFinite(item.percent)) continue;
      const scope = scoped ? item.scope?.trim() : undefined;
      if (scoped && !scope) continue;
      const label = (item.label ?? item.window)?.trim();
      result.push({
        usedPercent: item.percent,
        ...(label ? { label } : {}),
        ...(item.resetAt ? { resetAt: item.resetAt } : {}),
        ...(scope ? { scope } : {}),
      });
    }
  };
  push(quota.quotaUsages, false);
  push(quota.scopedQuotaUsages, true);
  return result;
}

/**
 * Computes the tightest remaining quota percentage (0-100) from a provider
 * `LlmUsage` reading pushed over WebSocket, matching the catalog's `quota` view.
 * When only scoped windows exist, matches Hub's `registrationShownQuotaReading`
 * (the best available scope).
 */
function remainingPercentFromUsage(quota: LlmUsage): number | undefined {
  if (quota.quotaState === "exhausted") return 0;
  const tightestRemaining = (items: readonly LlmQuotaUsage[] | undefined) => {
    if (!Array.isArray(items) || items.length === 0) return undefined;
    let tightest = 100;
    let found = false;
    for (const item of items) {
      if (typeof item.percent === "number" && Number.isFinite(item.percent)) {
        const remaining = Math.max(0, Math.min(100, Math.round(100 - item.percent)));
        if (!found || remaining < tightest) tightest = remaining;
        found = true;
      }
    }
    return found ? tightest : undefined;
  };
  const account = tightestRemaining(quota.quotaUsages);
  if (account !== undefined) return account;
  if (!Array.isArray(quota.scopedQuotaUsages) || quota.scopedQuotaUsages.length === 0) return undefined;
  const byScope = new Map<string, LlmQuotaUsage[]>();
  for (const item of quota.scopedQuotaUsages) {
    const scope = item.scope?.trim();
    if (!scope) continue;
    const list = byScope.get(scope);
    if (list) list.push(item);
    else byScope.set(scope, [item]);
  }
  let best: number | undefined;
  for (const list of byScope.values()) {
    const remaining = tightestRemaining(list);
    if (remaining !== undefined && (best === undefined || remaining > best)) best = remaining;
  }
  return best;
}

function nextQuotaExpiry(observedAt: string, prevExpiresAt?: string): string {
  const observedMs = Date.parse(observedAt);
  const prevMs = Date.parse(prevExpiresAt ?? "");
  const derivedMs = Number.isFinite(observedMs) ? observedMs + ROUTING_QUOTA_MAX_AGE_MS : NaN;
  const best = Number.isFinite(derivedMs) && Number.isFinite(prevMs)
    ? Math.max(derivedMs, prevMs)
    : Number.isFinite(derivedMs) ? derivedMs : prevMs;
  return Number.isFinite(best) ? new Date(best).toISOString() : observedAt;
}

/**
 * Converts a registration catalog's current `live.quota` or `live.balance`
 * into an `LlmUsage` reading suitable for Channel Agent cards and limit badges.
 */
export function registrationLiveQuotaUsage(
  live: AgentRegistrationLiveState | undefined,
  now = Date.now(),
): LlmUsage | undefined {
  if (live?.quota) {
    const expiresMs = Date.parse(live.quota.expiresAt);
    if (Number.isFinite(expiresMs) && expiresMs <= now) return undefined;
    const quotaUsages: LlmQuotaUsage[] = [];
    const scopedQuotaUsages: LlmQuotaUsage[] = [];
    for (const window of live.quota.windows ?? []) {
      const entry: LlmQuotaUsage = {
        percent: window.usedPercent,
        ...(window.label ? { label: window.label } : {}),
        ...(window.resetAt ? { resetAt: window.resetAt } : {}),
        ...(window.scope ? { scope: window.scope } : {}),
      };
      if (window.scope) scopedQuotaUsages.push(entry);
      else quotaUsages.push(entry);
    }
    if (quotaUsages.length === 0 && scopedQuotaUsages.length === 0 && !live.quota.account) {
      if (live.quota.remainingPercent <= 0) {
        return { quotaState: "exhausted", quotaObservedAt: live.quota.observedAt };
      }
      return undefined;
    }
    return {
      quotaSource: "provider_api",
      quotaState: "observed",
      quotaObservedAt: live.quota.observedAt,
      quotaUsages,
      ...(scopedQuotaUsages.length > 0 ? { scopedQuotaUsages } : {}),
      ...(live.quota.account ? { quotaAccount: live.quota.account } : {}),
    };
  }
  if (live?.balance) {
    const expiresMs = Date.parse(live.balance.expiresAt);
    if (Number.isFinite(expiresMs) && expiresMs <= now) return undefined;
    return {
      quotaSource: "provider_api",
      quotaState: "observed",
      quotaObservedAt: live.balance.observedAt,
      quotaUsages: [],
      quotaAccount: {
        ...(live.balance.allowed !== undefined ? { allowed: live.balance.allowed } : {}),
        credits: { balance: live.balance.amount, currency: live.balance.currency },
      },
    };
  }
  return undefined;
}

/**
 * Chooses the authoritative quota between a live Instance reading (`primary`)
 * and a registration catalog reading (`fallback`): prefers the newer observation
 * when both have timestamps, preserves an explicit newer `unknown` clear, and
 * fills missing Instance quota from the catalog.
 */
export function resolveQuotaUsage(
  primary: LlmUsage | undefined,
  fallback: LlmUsage | undefined,
): LlmUsage | undefined {
  if (!fallback) return primary;
  if (!primary) return fallback;
  const primaryTime = Date.parse(primary.quotaObservedAt ?? "");
  const fallbackTime = Date.parse(fallback.quotaObservedAt ?? "");
  if (primary.quotaState === "unknown") {
    if (Number.isFinite(primaryTime) && (!Number.isFinite(fallbackTime) || fallbackTime <= primaryTime)) {
      return primary;
    }
    return fallback;
  }
  if (hasProviderQuotaReading(primary) || primary.quotaState === "exhausted") {
    if (Number.isFinite(primaryTime) && Number.isFinite(fallbackTime) && fallbackTime > primaryTime) {
      return fallback;
    }
    return primary;
  }
  return fallback;
}

/**
 * Enriches an Instance's `usage` with its registration's current catalog quota
 * when the Instance lacks a newer reading, preserving all per-Instance counters.
 */
export function resolveInstanceUsageWithRegistration(
  usage: LlmUsage | undefined,
  live: AgentRegistrationLiveState | undefined,
  now = Date.now(),
): LlmUsage | undefined {
  const regUsage = registrationLiveQuotaUsage(live, now);
  if (!regUsage) return usage;
  const chosen = resolveQuotaUsage(usage, regUsage);
  if (chosen === usage) return usage;
  return mergeUsageAttributes(usageWithoutQuota(usage), chosen);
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
  const windows = windowsFromUsage(quota);
  const balance = windows.length === 0 ? quotaAccountBalance(quota.quotaAccount) : undefined;
  const remainingPercent = remainingPercentFromUsage(quota);
  const registrations = catalog.registrations.map((entry) => {
    if (!sameAgentRegistration(entry.key, registration)) return entry;
    matched = true;
    if (!entry.live) return entry;
    if (quota.quotaState === "unknown") {
      if (!entry.live.quota && !entry.live.balance) return entry;
      changed = true;
      const { quota: _removedQuota, balance: _removedBalance, ...restLive } = entry.live;
      return { ...entry, live: restLive };
    }
    if (balance) {
      const prevBalance = entry.live.balance;
      const observedAt = quota.quotaObservedAt ?? prevBalance?.observedAt ?? new Date().toISOString();
      const expiresAt = nextQuotaExpiry(observedAt, prevBalance?.expiresAt);
      const nextBalance = {
        amount: balance.amount,
        currency: balance.currency,
        ...(quota.quotaAccount?.allowed !== undefined ? { allowed: quota.quotaAccount.allowed } : {}),
        observedAt,
        expiresAt,
      };
      if (sameValue(nextBalance, prevBalance) && !entry.live.quota) return entry;
      changed = true;
      const { quota: _removedQuota, ...restLive } = entry.live;
      return { ...entry, live: { ...restLive, balance: nextBalance } };
    }
    if (remainingPercent === undefined) return entry;
    const prevQuota = entry.live.quota;
    const observedAt = quota.quotaObservedAt ?? prevQuota?.observedAt ?? new Date().toISOString();
    const expiresAt = nextQuotaExpiry(observedAt, prevQuota?.expiresAt);
    const { account: _prevAccount, windows: _prevWindows, ...prevQuotaRest } = prevQuota ?? {};
    const nextWindows = windows.length > 0 ? windows : _prevWindows;
    const nextQuota = {
      ...prevQuotaRest,
      remainingPercent,
      observedAt,
      expiresAt,
      ...(nextWindows && nextWindows.length > 0 ? { windows: nextWindows } : {}),
      ...(quota.quotaAccount ? { account: quota.quotaAccount } : {}),
    };
    if (sameValue(nextQuota, prevQuota) && !entry.live.balance) return entry;
    changed = true;
    const { balance: _removedBalance, ...restLive } = entry.live;
    return { ...entry, live: { ...restLive, quota: nextQuota } };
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
