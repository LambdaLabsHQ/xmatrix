import { decodeChannelSnapshot, encodeChannelSnapshot, presenceInstanceId, reduceChannelPresence, withRegistrationQuota } from "@xmatrix/protocol";
import { readRegistrationQuotaState, registrationQuotaKey, type AuthorityDatabase,
  type RegistrationQuotaKey } from "@xmatrix/db";
import type { LlmUsage, SerializedChannel } from "@xmatrix/protocol";

/** Channels passed here have already been authorized and their registration keys are server-derived. */
export async function projectRegistrationQuota(database: AuthorityDatabase,
  channels: readonly Record<string, unknown>[], requestId: string): Promise<void> {
  const keys = new Map<string, RegistrationQuotaKey>();
  const targets: Array<{
    raw: Record<string, unknown>;
    channel: ReturnType<typeof decodeChannelSnapshot>;
  }> = [];
  for (const raw of channels) {
    const rawPresence = raw.memberPresence;
    if (!rawPresence || typeof rawPresence !== "object" || Array.isArray(rawPresence)) continue;
    const entries = Object.values(rawPresence as Record<string, { registration?: unknown }>);
    if (!entries.some((entry) => entry?.registration)) continue;
    const channel = decodeChannelSnapshot(raw as unknown as SerializedChannel);
    if (!channel.presence) continue;
    let hasRegistration = false;
    for (const instance of channel.presence.instances.values()) {
      if (!instance.registration) continue;
      hasRegistration = true;
      keys.set(registrationQuotaKey(instance.registration), instance.registration);
    }
    if (hasRegistration) targets.push({ raw, channel });
  }
  if (targets.length === 0) return;
  const unique = [...keys.values()];
  const quotas = new Map<string, LlmUsage>();
  for (let offset = 0; offset < unique.length; offset += 512) {
    for (const [key, quota] of await readRegistrationQuotaState(database, unique.slice(offset, offset + 512), requestId)) quotas.set(key, quota);
  }
  for (const { raw, channel } of targets) {
    let presence = channel.presence!;
    for (const instance of presence.instances.values()) {
      const quota = instance.registration ? quotas.get(registrationQuotaKey(instance.registration)) : undefined;
      presence = reduceChannelPresence(presence, { type: "quota", instanceId: instance.id,
        usage: withRegistrationQuota(instance.usage, quota) });
    }
    Object.assign(raw, encodeChannelSnapshot({ ...channel, presence }));
  }
}

export function channelInstanceQuota(channel: SerializedChannel, instanceId: string): LlmUsage | undefined {
  return decodeChannelSnapshot(channel).presence?.instances.get(presenceInstanceId(instanceId))?.usage;
}
