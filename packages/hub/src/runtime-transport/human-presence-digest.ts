import { mergeInstanceActivity, type InstanceActivity, type SerializedAgent } from "@xmatrix/protocol";
import type { HumanPresenceDigestMessage } from "@xmatrix/protocol/connections/human";

export const HUMAN_PRESENCE_DIGEST_INTERVAL_MS = 1_000;

export class HumanPresenceDigests {
  private readonly pending = new Map<WebSocket, {
    agents: Map<string, SerializedAgent>;
    activities: Map<string, InstanceActivity>;
    timer: ReturnType<typeof setTimeout>;
  }>();

  constructor(
    private readonly send: (socket: WebSocket, message: HumanPresenceDigestMessage | { type: "instance_activity"; activities: InstanceActivity[] }) => void,
    private readonly intervalMs = HUMAN_PRESENCE_DIGEST_INTERVAL_MS,
  ) {}

  add(socket: WebSocket, agent: SerializedAgent, intervalMs?: number): void {
    const entry = this.window(socket, intervalMs);
    const key = `${agent.id}\u0000${(agent.instances ?? []).map((i) => i.id).sort().join(",")}`;
    entry.agents.delete(key);
    entry.agents.set(key, agent);
  }

  addActivity(socket: WebSocket, activity: InstanceActivity, intervalMs?: number): void {
    const entry = this.window(socket, intervalMs);
    entry.activities.set(activity.instanceId, mergeInstanceActivity(entry.activities.get(activity.instanceId), activity));
  }

  private window(socket: WebSocket, intervalMs?: number) {
    const existing = this.pending.get(socket);
    if (existing && existing.agents.size + existing.activities.size >= 512) this.flush(socket);
    let entry = this.pending.get(socket);
    if (!entry) {
      const delayMs = typeof intervalMs === "number" && intervalMs > 0 ? intervalMs : this.intervalMs;
      entry = { agents: new Map(), activities: new Map(), timer: setTimeout(() => this.flush(socket), delayMs) };
      this.pending.set(socket, entry);
    }
    return entry;
  }

  private take(socket: WebSocket) {
    const entry = this.pending.get(socket);
    if (!entry) return undefined;
    clearTimeout(entry.timer);
    this.pending.delete(socket);
    return entry;
  }

  flush(socket: WebSocket): void {
    const entry = this.take(socket);
    if (!entry) return;
    if (entry.agents.size) this.send(socket, { type: "presence_digest", agents: [...entry.agents.values()] });
    if (entry.activities.size) this.send(socket, { type: "instance_activity", activities: [...entry.activities.values()] });
  }

  discard(socket: WebSocket): void { this.take(socket); }
}
