import {
  parseAgentInterruptCommand,
  plainRecord as record,
  type AgentTurnInterruptOutcome,
  type CommandResultTurnInterruptOutcome,
} from "@xmatrix/protocol";
import { recordCommandResult } from "./command-result";
import { RELAY_RUNTIME_AGENT_TURN_INTERRUPT_PATH } from "./product-agent-model-effort";
import { relayRuntimeCellsForOwners } from "./relay-authority-locator";
import { runtimeRepository } from "./runtime";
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

function selectInterruptTargets(
  targets: readonly AuthorizedLiveTarget[],
  command: { target: string; all: boolean },
): AuthorizedLiveTarget[] {
  if (command.all) return [...targets];
  const wanted = command.target.trim().toLowerCase();
  if (!wanted) return [];
  const exact = targets.filter((item) => item.mentionTarget.toLowerCase() === wanted);
  if (exact.length > 0) return exact;
  if (!wanted.includes(":")) {
    return targets.filter((item) => item.mentionTarget.toLowerCase().startsWith(`${wanted}:`));
  }
  return [];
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

export function formatTurnInterruptReceipt(
  targetLabel: string,
  outcomes: readonly AgentInstanceTurnInterruptOutcome[],
): string {
  if (outcomes.length === 0) {
    return `未找到在线的 ${targetLabel}，没有中断任何轮次。`;
  }
  const lines = outcomes.map((item) => {
    const label = item.mentionTarget ? `@${item.mentionTarget}` : targetLabel;
    switch (item.status) {
      case "interrupted":
        return `已中断 ${label} 的当前轮，实例仍在运行（空闲待命）。`;
      case "idle":
        return `${label} 当前未在执行轮次，实例仍在运行（空闲待命）。`;
      case "unsupported":
        return item.message || `${label} 当前不支持中断本轮（可升级 CLI 或使用 /stop）。`;
      case "no_instance":
        return `未找到在线的 ${label}，没有中断任何轮次。`;
      case "error":
        return item.message || `${label} 仍在运行（中断未完成，实例未转为 /stop）。`;
    }
  });
  return lines.join(" ");
}

/**
 * Direct HTTP turn interrupt for one exact Instance (`POST .../agent-instances/:instanceId/interrupt`),
 * enforcing the same authorization as `/stop` and never touching the stop fence.
 */
export async function interruptAgentInstanceDirect(env: Env, input: {
  channelId: string;
  instanceId: string;
  actorUserId: string;
  reason?: string;
}): Promise<AgentInstanceTurnInterruptOutcome> {
  const authorized = await listAuthorizedInterruptTargets(env, input.channelId, input.actorUserId);
  const target = authorized.find((item) => item.instanceId === input.instanceId);
  if (!target) {
    return { status: "no_instance", instanceId: input.instanceId, message: "Instance is not live in this Channel." };
  }
  const outcomes = await dispatchInterruptToCells(env, [target], input.channelId, input.reason);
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
  recordReceipt?: (input: {
    channelId: string;
    messageId: string;
    text: string;
    outcomes?: CommandResultTurnInterruptOutcome[];
  }) => Promise<void>;
}

function toReceiptOutcomes(
  outcomes: readonly AgentInstanceTurnInterruptOutcome[],
  fallbackTarget?: string,
): CommandResultTurnInterruptOutcome[] {
  if (outcomes.length === 0) {
    return [{ status: "no_instance", ...(fallbackTarget ? { mentionTarget: fallbackTarget } : {}) }];
  }
  return outcomes.map((item) => ({
    status: item.status,
    ...(item.instanceId ? { instanceId: item.instanceId } : {}),
    ...(item.mentionTarget ? { mentionTarget: item.mentionTarget } : {}),
  }));
}

/**
 * Execute `@<target>:interrupt` / `/interrupt <target>` committed in a Channel.
 * Never fences `data.runs` or sends `machine_stop_agent`; records a distinct
 * CommandResult receipt so readers immediately see the Instance is still alive.
 */
export async function dispatchProductAgentTurnInterruptAfterAuthorityMessage(
  input: {
    env: Env;
    channelId: string;
    messageId: string;
    body: string;
    actorUserId: string;
  },
  dependencies: ProductAgentTurnInterruptDependencies = {},
): Promise<{ outcomes: AgentInstanceTurnInterruptOutcome[]; refusals: string[] }> {
  const command = parseAgentInterruptCommand(input.body);
  if (!command) return { outcomes: [], refusals: [] };
  const targetLabel = command.all ? "所有在线实例" : `@${command.target}`;
  const writeReceipt = dependencies.recordReceipt ?? (({ channelId, messageId, text, outcomes }) =>
    recordCommandResult(input.env, {
      channelId,
      messageId,
      key: "turn-interrupt",
      entry: { note: { text, ...(outcomes?.length ? { outcomes } : {}) } },
    }));
  let authorized: AuthorizedLiveTarget[];
  try {
    authorized = dependencies.listAuthorizedTargets
      ? await dependencies.listAuthorizedTargets(input.channelId, input.actorUserId)
      : await listAuthorizedInterruptTargets(input.env, input.channelId, input.actorUserId);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    const text = `无法校验中断权限或读取在线实例：${detail}`;
    await writeReceipt({
      channelId: input.channelId,
      messageId: input.messageId,
      text,
      outcomes: [{ status: "error" }],
    });
    return { outcomes: [], refusals: [text] };
  }
  const matched = selectInterruptTargets(authorized, command);
  const outcomes = matched.length === 0
    ? []
    : dependencies.dispatchToCells
      ? await dependencies.dispatchToCells(matched, input.channelId, command.reason)
      : await dispatchInterruptToCells(input.env, matched, input.channelId, command.reason);
  const receipt = formatTurnInterruptReceipt(targetLabel, outcomes);
  await writeReceipt({
    channelId: input.channelId,
    messageId: input.messageId,
    text: receipt,
    outcomes: toReceiptOutcomes(outcomes, command.all ? undefined : command.target),
  });
  const refusals = outcomes.length === 0 || outcomes.some((item) => item.status === "error" || item.status === "unsupported")
    ? [receipt]
    : [];
  return { outcomes, refusals };
}
