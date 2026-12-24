import { registrationQuotaKey } from "@xmatrix/db";
import type { AgentRegistrationKey, InstanceRecord, LlmUsage } from "@xmatrix/protocol";
import { transientDurableObjectFailure } from "../durable-object-failure";
import { warnErrorCode } from "./relay-socket-port-shared";

export interface PresenceAudience {
  channelId: string;
  spaceId: string;
  readAt: number;
  registration?: AgentRegistrationKey;
  quotaCheckedThrough: number;
  record?: InstanceRecord;
}

export interface HeldQuota {
  quota: LlmUsage | undefined;
  readAt: number;
}

export type PresenceStorage = Pick<DurableObjectStorage, "get" | "put" | "delete" | "list">;

export const PRESENCE_AUDIENCE_TTL_MS = 10 * 60_000;
const AUDIENCE = "presence-audience:";
const QUOTA = "presence-quota:";
const HELD_IN_MEMORY = 1024;

/** In-memory + DO-storage cache of per-Instance presence audiences and registration quotas. */
export class PresenceAudiences {
  private readonly audiences = new Map<string, PresenceAudience>();
  private readonly quotas = new Map<string, HeldQuota>();

  constructor(private readonly storage?: PresenceStorage) {}

  private async runStorage<T>(operation: string, work: () => Promise<T>): Promise<T | undefined> {
    try {
      return await work();
    } catch (error: unknown) {
      if (!transientDurableObjectFailure(error)) throw error;
      warnErrorCode("Presence audience cache storage skipped during transient Durable Object failure", error, { operation });
      return undefined;
    }
  }

  private async readCached<T>(map: Map<string, T>, prefix: string, key: string, op: string): Promise<T | undefined> {
    const held = map.get(key) ?? (this.storage ? await this.runStorage(op, () => this.storage!.get<T>(prefix + key)) : undefined);
    if (held) hold(map, key, held);
    return held;
  }

  private async writeCached<T>(map: Map<string, T>, prefix: string, key: string, value: T, op: string): Promise<void> {
    hold(map, key, value);
    if (this.storage) await this.runStorage(op, () => this.storage!.put(prefix + key, value));
  }

  audience(instanceId: string): Promise<PresenceAudience | undefined> {
    return this.readCached(this.audiences, AUDIENCE, instanceId, "audience.get");
  }

  remember(instanceId: string, audience: PresenceAudience): Promise<void> {
    return this.writeCached(this.audiences, AUDIENCE, instanceId, audience, "audience.put");
  }

  async forget(instanceId: string): Promise<void> {
    this.audiences.delete(instanceId);
    if (this.storage) await this.runStorage("audience.delete", () => this.storage!.delete(AUDIENCE + instanceId));
  }

  async forgetSpace(spaceId: string, now = Date.now()): Promise<void> {
    const stale = (audience: PresenceAudience) =>
      audience.spaceId === spaceId || now - audience.readAt >= PRESENCE_AUDIENCE_TTL_MS;
    for (const [instanceId, audience] of this.audiences) {
      if (stale(audience)) this.audiences.delete(instanceId);
    }
    if (!this.storage) return;
    const stored = await this.runStorage("audience.list", () => this.storage!.list<PresenceAudience>({ prefix: AUDIENCE }));
    const keys = stored ? [...stored].filter(([, audience]) => stale(audience)).map(([key]) => key) : [];
    if (keys.length) await this.runStorage("audience.delete_space", () => this.storage!.delete(keys));
  }

  quota(registration: AgentRegistrationKey): Promise<HeldQuota | undefined> {
    return this.readCached(this.quotas, QUOTA, registrationQuotaKey(registration), "quota.get");
  }

  rememberQuota(registration: AgentRegistrationKey, quota: LlmUsage | undefined, now = Date.now()): Promise<void> {
    return this.writeCached(this.quotas, QUOTA, registrationQuotaKey(registration), { quota, readAt: now }, "quota.put");
  }
}

function hold<T>(map: Map<string, T>, key: string, value: T): void {
  map.delete(key);
  if (map.size >= HELD_IN_MEMORY) map.delete(map.keys().next().value!);
  map.set(key, value);
}
