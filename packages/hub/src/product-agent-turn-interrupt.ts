import {
  plainRecord as record,
  type AgentTurnInterruptOutcome,
} from "@xmatrix/protocol";
import { RELAY_RUNTIME_AGENT_TURN_INTERRUPT_PATH } from "./product-agent-model-effort";
import { relayRuntimeCellsForOwners } from "./relay-authority-locator";
import { runtimeRepository } from "./runtime-repository";
import type { AgentInstanceTurnInterruptOutcome } from "./runtime-transport/agent-instance-port";
import type { Env } from "./types";

interface AuthorizedLiveTarget {
  instanceId: string;
  mentionTarget: string;
  ownerUserId: string;
}

function parseInterruptOutcomes(value: unknown): AgentInstanceTurnInterruptOutcome[] {
  if (!Array.isArray(value)) return [];
  const validStatuses = new Set<AgentTurnInterruptOutcome | "no_instance">([
    "interrupted", "idle", "unsupported", "error", "no_instance",
  ]);
  const parsed: AgentInstanceTurnInterruptOutcome[] = [];
  for (const item of value) {
    const entry = record(item);
    const status = typeof entry?.status === "string" && validStatuses.has(entry.status as AgentTurnInterruptOutcome)
      ? entry.status as AgentInstanceTurnInterruptOutcome["status"]
      : undefined;
    if (!status) continue;
    parsed.push({
      status,
      ...(typeof entry?.instanceId === "string" && entry.instanceId ? { instanceId: entry.instanceId } : {}),
      ...(typeof entry?.mentionTarget === "string" && entry.mentionTarget ? { mentionTarget: entry.mentionTarget } : {}),
      ...(typeof entry?.executionId === "string" && entry.executionId ? { executionId: entry.executionId } : {}),
      ...(typeof entry?.message === "string" && entry.message.trim() ? { message: entry.message.trim() } : {}),
    });
  }
  return parsed;
}

/**
 * Authorize live targets using the exact same `listChannelAgentKillTargets`
 * policy that `/stop` enforces, so interrupt permissions stay identical to stop.
 */
async function listAuthorizedInterruptTargets(
  env: Env,
  channelId: string,
  actorUserId: string,
): Promise<AuthorizedLiveTarget[]> {
  const runtime = runtimeRepository(env);
  const targets: AuthorizedLiveTarget[] = [];
  let cursor: string | null = null;
  do {
    const page = await runtime.listChannelAgentKillTargets({
      requestId: crypto.randomUUID(),
      channelId,
      actorUserId,
      cursor,
      limit: 200,
    });
    for (const raw of page.targets) {
      const entry = record(raw);
      if (typeof entry?.instanceId === "string" && entry.instanceId &&
          typeof entry?.ownerUserId === "string" && entry.ownerUserId) {
        const mentionTarget = typeof entry.mentionTarget === "string" && entry.mentionTarget.trim()
          ? entry.mentionTarget.trim()
          : entry.instanceId;
        targets.push({ instanceId: entry.instanceId, mentionTarget, ownerUserId: entry.ownerUserId });
      }
    }
    cursor = typeof page.cursor === "string" ? page.cursor : null;
  } while (cursor);
  return targets;
}

async function dispatchInterruptToCells(
  env: Env,
  targets: readonly AuthorizedLiveTarget[],
  channelId: string,
  reason: string | undefined,
): Promise<AgentInstanceTurnInterruptOutcome[]> {
  const byOwner = new Map<string, string[]>();
  for (const item of targets) {
    const list = byOwner.get(item.ownerUserId);
    if (list) list.push(item.instanceId);
    else byOwner.set(item.ownerUserId, [item.instanceId]);
  }
  const batches = await Promise.all(
    Array.from(byOwner.entries()).map(async ([ownerUserId, instanceIds]): Promise<AgentInstanceTurnInterruptOutcome[]> => {
      const cells = relayRuntimeCellsForOwners(env, [ownerUserId]);
      const cellResults = await Promise.all(cells.map(async (cell): Promise<AgentInstanceTurnInterruptOutcome[]> => {
        const response = await cell.fetch(
          new Request(`https://relay-runtime.internal${RELAY_RUNTIME_AGENT_TURN_INTERRUPT_PATH}`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              channelId,
              instanceIds,
              ...(reason ? { reason } : {}),
            }),
          }),
        ).catch((error: unknown) => error instanceof Error ? error : new Error(String(error)));
        if (response instanceof Error) return [{ status: "error", message: response.message }];
        const body = record(await response.json().catch(() => undefined));
        if (!response.ok) {
          const detail = typeof body?.error === "string" && body.error.trim()
            ? body.error.trim()
            : `Runtime responded ${response.status}`;
          return [{ status: "error", message: detail }];
        }
        return parseInterruptOutcomes(body?.outcomes);
      }));
      return cellResults.flat();
    }),
  );
  return batches.flat();
}

/**
 * Direct HTTP turn interrupt for one exact Instance (`POST .../agent-instances/:instanceId/interrupt`),
 * enforcing the same authorization as declarative stop and never touching the stop fence.
 */
export async function interruptAgentInstanceDirect(
  env: Env,
  input: {
    channelId: string;
    instanceId: string;
    actorUserId: string;
    reason?: string;
  },
  dependencies: ProductAgentTurnInterruptDependencies = {},
): Promise<AgentInstanceTurnInterruptOutcome> {
  const authorized = dependencies.listAuthorizedTargets
    ? await dependencies.listAuthorizedTargets(input.channelId, input.actorUserId)
    : await listAuthorizedInterruptTargets(env, input.channelId, input.actorUserId);
  const target = authorized.find((item) => item.instanceId === input.instanceId);
  if (!target) {
    return { status: "no_instance", instanceId: input.instanceId, message: "Instance is not live in this Channel." };
  }
  const outcomes = dependencies.dispatchToCells
    ? await dependencies.dispatchToCells([target], input.channelId, input.reason)
    : await dispatchInterruptToCells(env, [target], input.channelId, input.reason);
  return outcomes[0] ?? {
    status: "no_instance",
    instanceId: target.instanceId,
    mentionTarget: target.mentionTarget,
    message: "Instance is not connected.",
  };
}

export interface ProductAgentTurnInterruptDependencies {
  listAuthorizedTargets?: (channelId: string, actorUserId: string) => Promise<AuthorizedLiveTarget[]>;
  dispatchToCells?: (
    targets: readonly AuthorizedLiveTarget[],
    channelId: string,
    reason: string | undefined,
  ) => Promise<AgentInstanceTurnInterruptOutcome[]>;
}
