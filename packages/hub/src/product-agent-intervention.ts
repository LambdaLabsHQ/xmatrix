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

/** Push the stopped Run's whole checkout to `branch` (docs/same-machine-instance-handoff.md §2.1). */
export interface ProductAgentHandoffExport {
  branch: string;
  channelId: string;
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
   * Stop the target, with `handoffExport` so its daemon carries its checkout
   * to a handoff branch, and wait up to `timeoutMs` for the daemon's report.
   * The reported `handoffExport` is the export outcome, and `handoffContext`
   * the source's conversation; a daemon that predates either reports none.
   */
  issueHandoffStop?(
    target: ProductAgentKillTarget,
    controlId: string,
    reason: string,
    channelId: string,
    handoffExport: ProductAgentHandoffExport | undefined,
    timeoutMs: number,
  ): Promise<{
    stopped: boolean;
    handoffExport?: Record<string, unknown>;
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
  stopResting?(channelId: string, target: { mention?: string; exclude: readonly string[] }):
    Promise<Array<{ instanceId: string; mentionTarget: string }>>;
}

/** The exact stop was queued, but host termination is not confirmed yet. */
export class AgentStopPendingError extends Error {}

export const parseProductAgentStopCommand = parseAgentStopCommand;
