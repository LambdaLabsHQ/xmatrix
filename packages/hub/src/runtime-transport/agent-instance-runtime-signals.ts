import type { AgentInstanceClientMessage, AgentTurnInterruptOutcome } from "@xmatrix/protocol/connections/agent-instance";
import type { AgentInstanceControlSwitchBinding, AgentInstanceRuntimeSession } from "./agent-instance-port";
import { agentRuntimePresentation } from "./agent-instance-presentation";
import { omitUndefined } from "./relay-socket-port-shared";

type Message<Type extends AgentInstanceClientMessage["type"]> = Extract<AgentInstanceClientMessage, { type: Type }>;

export type AgentInstanceRuntimeSignal =
  | Message<"client_network_sample"> | Message<"presence_update">
  | Message<"agent_model_switch_result"> | Message<"agent_effort_switch_result">
  | Message<"agent_turn_interrupt_result"> | Message<"agent_lifecycle"> | Message<"event_publish">;

export interface RuntimeAnalyticsSink {
  writeDataPoint(event: { blobs?: string[]; doubles?: number[]; indexes?: string[] }): void;
}

export interface AgentInstanceRuntimeFanout {
  publish(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"presence_update"> | Message<"agent_lifecycle"> | Message<"event_publish">,
  ): void | Promise<void>;
}

export type AgentInstanceControlResultBinding = AgentInstanceControlSwitchBinding;

export interface AgentInstanceControlResult extends AgentInstanceControlResultBinding {
  value?: string;
  error?: string;
  interruptedTurn?: boolean;
  queued?: boolean;
  interruptOutcome?: AgentTurnInterruptOutcome;
  executionId?: string;
}

export class AgentInstanceControlWaiterError extends Error {
  constructor(readonly code: "duplicate" | "binding_mismatch" | "unknown_or_expired" | "timeout" | "runtime_crash") {
    super(`Agent Instance control waiter failed: ${code}`);
    this.name = "AgentInstanceControlWaiterError";
  }
}

interface PendingControlWaiter {
  binding: AgentInstanceControlResultBinding;
  resolve(result: AgentInstanceControlResult): void;
  reject(error: AgentInstanceControlWaiterError): void;
  timer: ReturnType<typeof setTimeout>;
}

/** Process-memory rendezvous for a live switch/interrupt request and its exact Instance result. */
export class AgentInstanceControlResultWaiterRegistry {
  private readonly pending = new Map<string, PendingControlWaiter>();

  register(binding: AgentInstanceControlResultBinding, timeoutMs: number): Promise<AgentInstanceControlResult> {
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 5 * 60_000) {
      throw new Error("Agent Instance control waiter timeout is invalid");
    }
    const key = waiterKey(binding);
    if (this.pending.has(key)) throw new AgentInstanceControlWaiterError("duplicate");
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(key);
        reject(new AgentInstanceControlWaiterError("timeout"));
      }, timeoutMs);
      this.pending.set(key, { binding: { ...binding }, resolve, reject, timer });
    });
  }

  complete(result: AgentInstanceControlResult): void {
    const key = waiterKey(result);
    const waiter = this.pending.get(key);
    if (!waiter) {
      const sameRequest = [...this.pending.values()].some(({ binding }) =>
        binding.kind === result.kind && binding.requestId === result.requestId);
      throw new AgentInstanceControlWaiterError(sameRequest ? "binding_mismatch" : "unknown_or_expired");
    }
    if (result.kind === "interrupt") {
      if (!result.interruptOutcome) throw new Error("interrupt result requires an outcome");
    } else if (!result.value?.trim() && !result.error?.trim()) {
      throw new Error(`${result.kind} switch result requires a value or error`);
    }
    clearTimeout(waiter.timer);
    this.pending.delete(key);
    waiter.resolve({ ...result });
  }

  get size(): number { return this.pending.size; }
}

/** Zero-Authority-storage router for live Agent Instance signals. */
export class AgentInstanceRuntimeSignalRouter {
  constructor(
    private readonly analytics: RuntimeAnalyticsSink,
    private readonly fanout: AgentInstanceRuntimeFanout,
    private readonly controlWaiters: AgentInstanceControlResultWaiterRegistry,
  ) {}

  async route(session: Readonly<AgentInstanceRuntimeSession>, message: AgentInstanceRuntimeSignal): Promise<void> {
    switch (message.type) {
      case "client_network_sample":
        this.assertChannel(session, message.channelId);
        this.analytics.writeDataPoint({
          indexes: [session.principal.ownerUserId],
          blobs: [
            "agent_instance_network", message.clientKind, message.mode, message.networkState,
            message.result, session.principal.runId, session.run.instanceId, message.channelId,
          ],
          doubles: [message.latencyMs ?? -1, message.entryCount ?? -1, message.reconnectAttempt ?? -1],
        });
        return;
      case "presence_update":
        await this.fanout.publish(session, {
          ...message,
          ...(message.runtimeState ? { runtimeState: agentRuntimePresentation(message.runtimeState) } : {}),
        });
        return;
      case "agent_model_switch_result":
      case "agent_effort_switch_result": {
        const kind = message.type === "agent_model_switch_result" ? "model" : "effort";
        const value = message.type === "agent_model_switch_result" ? message.model : message.effort;
        if (!value?.trim() && !message.error?.trim()) throw new Error(`${kind} switch result requires a value or error`);
        this.completeSessionWaiter(session, kind, message.requestId, omitUndefined({
          value: value || undefined,
          error: message.error || undefined,
          interruptedTurn: message.interruptedTurn === true || undefined,
          queued: message.queued === true || undefined,
        }));
        return;
      }
      case "agent_turn_interrupt_result":
        this.completeSessionWaiter(session, "interrupt", message.requestId, omitUndefined({
          interruptOutcome: message.outcome,
          executionId: message.executionId || undefined,
          error: message.error || undefined,
        }));
        return;
      case "agent_lifecycle":
      case "event_publish":
        if (message.channelId) this.assertChannel(session, message.channelId);
        await this.fanout.publish(session, message);
        return;
    }
  }

  private assertChannel(session: Readonly<AgentInstanceRuntimeSession>, channelId: string): void {
    if (channelId !== session.principal.channelId || channelId !== session.run.channelId) {
      throw new Error("Agent Instance runtime signal does not match the run-bound channel");
    }
  }

  private completeSessionWaiter(
    session: Readonly<AgentInstanceRuntimeSession>,
    kind: AgentInstanceControlResultBinding["kind"],
    requestId: string,
    fields: Omit<AgentInstanceControlResult, keyof AgentInstanceControlResultBinding>,
  ): void {
    try {
      this.controlWaiters.complete({
        kind,
        ownerUserId: session.principal.ownerUserId,
        agentId: session.principal.agentId,
        runId: session.principal.runId,
        instanceId: session.run.instanceId,
        requestId,
        ...fields,
      });
    } catch (caught) {
      if (caught instanceof AgentInstanceControlWaiterError && caught.code === "unknown_or_expired") {
        console.warn("Ignoring late or expired Agent Instance control result", { kind });
        return;
      }
      throw caught;
    }
  }
}

function waiterKey(binding: AgentInstanceControlResultBinding): string {
  return JSON.stringify([
    binding.kind, binding.ownerUserId, binding.agentId, binding.runId, binding.instanceId, binding.requestId,
  ]);
}
