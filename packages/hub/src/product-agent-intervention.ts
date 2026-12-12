import { parseAgentStopCommand } from "@xmatrix/protocol";

export interface ProductAgentKillTarget {
  instanceId: string;
  runId: string;
  agentId: string;
  mentionTarget: string;
  ownerUserId: string;
  machineOwnerUserId: string;
  machineId: string;
  hostId: string;
  executionKey?: string;
  resumeSessionKey?: string;
  repoPool?: { repoIdentity: string; repoKeyId: string; slotId: string };
  /** Set when a `/kill all` already fenced this Run in its message append. */
  stopRequestSourceMessageId?: string;
}

export interface ProductAgentHandoffSource {
  instanceId: string;
  runId: string;
}

export interface ProductAgentInterventionPort {
  /** A handoff also stops an exited source's rest, so it cannot wake again. */
  listKillTargets(channelId: string, handoffSource?: ProductAgentHandoffSource): Promise<ProductAgentKillTarget[]>;
  issueStop(
    target: ProductAgentKillTarget,
    controlId: string,
    reason: string,
    channelId?: string,
    waitForTermination?: boolean,
  ): Promise<void>;
  /**
   * Stop the target for a handoff so its daemon packages any uncommitted
   * checkouts locally for P2P E2EE transfer and exports its conversation, and
   * wait up to `timeoutMs` for the daemon's report.
   */
  issueHandoffStop?(
    target: ProductAgentKillTarget,
    controlId: string,
    reason: string,
    channelId: string,
    preserveInstanceForReborn: boolean,
    timeoutMs: number,
  ): Promise<{
    stopped: boolean;
    handoffContext?: Record<string, unknown>;
    handoffPackage?: Record<string, unknown>;
  }>;
  /**
   * Whether the target's machine daemon is online to receive a stop now;
   * `undefined` when that could not be read. A stop to an offline daemon
   * stays queued and only applies once the daemon reconnects.
   */
  daemonOnline?(target: ProductAgentKillTarget): Promise<boolean | undefined>;
  /** `key` distinguishes this command's notices; each key posts at most once. */
  /** A Channel fact that answers no command, such as an Agent leaving. */
  publishSystemNotice(channelId: string, body: string): Promise<void>;
  /** What the stop command came to, recorded on the command. `outcome` is set
   * on a note that is the stop's whole answer, because no Run was fenced. */
  recordResult(channelId: string, text: string, key?: "host-cleanup", outcome?: "stopped" | "not_stopped"): Promise<void>;
  /**
   * Stop resting Instances, which have no process to terminate: they simply
   * stop waking (docs/instance-sleep.md §4). `mention` selects one
   * `name:ordinal`; without it every resting Instance not in `exclude` stops.
   */
  stopResting?(channelId: string, target: { mention?: string; instanceId?: string; exclude: readonly string[] }):
    Promise<Array<{ instanceId: string; mentionTarget: string }>>;
}

/** The exact stop was queued, but host termination is not confirmed yet. */
export class AgentStopPendingError extends Error {}

export const parseProductAgentStopCommand = parseAgentStopCommand;
