import {
  PostgresAgentInboxRepository,
  type AgentInboxEntry,
  type AuthorityDatabase,
  type DatabasePlacementContext,
  type EnqueueAgentInboxInput,
} from "@xmatrix/db";
import { extractAgentInboxWakeSpec, plainRecord, QUESTIONNAIRE_ANSWER_WAKE_KIND } from "@xmatrix/protocol";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { relayRuntimeCellsForOwners } from "./relay-authority-locator";
import {
  postgresMessageLiveAudience,
  postgresMessageRoute,
  withPostgresMessageRequestScope,
} from "./postgres-message-authority";
import type { Env } from "./types";

export interface MirrorAgentInboxWakeDependencies {
  database?: AuthorityDatabase;
  enqueue?: (input: EnqueueAgentInboxInput) => Promise<{ inserted: boolean }>;
}

/** Internal Runtime-cell route delivering one typed Agent Inbox wake frame. */
export const RELAY_RUNTIME_AGENT_INBOX_WAKE_PATH = "/internal/product-agent/agent-inbox-wake";

export interface AgentInboxWakeFrame {
  readonly type: "agent_inbox_wake";
  readonly channelId: string;
  readonly inboxId: string;
  readonly wakeKind: string;
  readonly sourceBlockId?: string;
  readonly payload: Record<string, unknown>;
}

function agentInboxRepository(env: Env, dependencies: { database?: AuthorityDatabase } = {}):
  PostgresAgentInboxRepository {
  const database = dependencies.database ?? createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-agent-inbox",
    statementTimeoutMs: 2_000,
    transactionTimeoutMs: 4_000,
    lockTimeoutMs: 1_000,
  });
  return new PostgresAgentInboxRepository(database);
}

async function resolveAgentInboxPlacement(
  env: Env,
  channelId: string,
  requestId: string,
  placement?: DatabasePlacementContext,
): Promise<DatabasePlacementContext> {
  if (placement) return placement;
  const route = await postgresMessageRoute(env, channelId, requestId);
  return { spaceId: route.spaceId, shardId: route.shardId, placementEpoch: route.placementEpoch };
}

/**
 * Persists Agent-only runtime coordination wakes into `data.agent_inbox` at the
 * single Hub append boundary so runtime inbox state lives in its own table
 * independent of Document Blocks.
 */
export async function mirrorAgentInboxWake(
  env: Env,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly command: Record<string, unknown>;
    readonly placement?: DatabasePlacementContext;
  },
  dependencies: MirrorAgentInboxWakeDependencies = {},
): Promise<boolean> {
  const residual = plainRecord(input.command.residual);
  const appMetadata = plainRecord(residual?.appMetadata);
  const replyToMessageId = typeof residual?.replyToMessageId === "string"
    ? residual.replyToMessageId
    : typeof input.command.replyToMessageId === "string"
      ? input.command.replyToMessageId
      : null;
  const spec = extractAgentInboxWakeSpec({ metadata: appMetadata, replyToMessageId });
  if (!spec) return false;
  const inboxId = typeof input.command.messageId === "string" && input.command.messageId.trim()
    ? input.command.messageId.trim().slice(0, 300)
    : "";
  if (!inboxId) return false;
  const body = typeof input.command.body === "string" ? input.command.body : "";
  await enqueueAgentInboxWake(env, {
    requestId: `agent-inbox:${inboxId}`.slice(0, 200),
    spaceId: input.spaceId,
    channelId: input.channelId,
    inboxId,
    targetInstanceId: spec.targetInstanceId,
    wakeKind: spec.wakeKind,
    sourceBlockId: spec.sourceBlockId,
    body,
    payload: appMetadata ?? {},
    ...(input.placement ? { placement: input.placement } : {}),
  }, dependencies);
  return true;
}

/** Insert one durable runtime wake into `data.agent_inbox` (idempotent by inboxId). */
export async function enqueueAgentInboxWake(
  env: Env,
  input: EnqueueAgentInboxInput,
  dependencies: { database?: AuthorityDatabase; enqueue?: (entry: EnqueueAgentInboxInput) => Promise<{ inserted: boolean }> } = {},
): Promise<{ inserted: boolean }> {
  if (dependencies.enqueue) return dependencies.enqueue(input);
  const placement = await resolveAgentInboxPlacement(env, input.channelId, input.requestId, input.placement);
  return agentInboxRepository(env, dependencies).enqueue({ ...input, placement });
}

/** Replay only wakes consumed by the runtime. Mirrors must not fill the pending window. */
export async function listPendingAgentInboxWakes(
  env: Env,
  input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
    readonly instanceId: string;
    readonly limit?: number;
    readonly placement?: DatabasePlacementContext;
  },
  dependencies: { database?: AuthorityDatabase; listPending?: (entry: Parameters<PostgresAgentInboxRepository["listPendingForInstance"]>[0]) => Promise<AgentInboxEntry[]> } = {},
): Promise<AgentInboxEntry[]> {
  const wakeKind = QUESTIONNAIRE_ANSWER_WAKE_KIND;
  if (dependencies.listPending) return dependencies.listPending({ ...input, wakeKind });
  const placement = await resolveAgentInboxPlacement(env, input.channelId, input.requestId, input.placement);
  return agentInboxRepository(env, dependencies).listPendingForInstance({ ...input, placement, wakeKind });
}

/** Mark one runtime inbox wake consumed so reconnect never replays it. */
export async function acknowledgeAgentInboxWake(
  env: Env,
  input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
    readonly inboxId: string;
    readonly instanceId: string;
    readonly placement?: DatabasePlacementContext;
  },
  dependencies: { database?: AuthorityDatabase; acknowledge?: (entry: Parameters<PostgresAgentInboxRepository["acknowledge"]>[0]) => Promise<boolean> } = {},
): Promise<boolean> {
  const wakeKind = QUESTIONNAIRE_ANSWER_WAKE_KIND;
  if (dependencies.acknowledge) return dependencies.acknowledge({ ...input, wakeKind });
  const placement = await resolveAgentInboxPlacement(env, input.channelId, input.requestId, input.placement);
  return agentInboxRepository(env, dependencies).acknowledge({ ...input, placement, wakeKind });
}

/**
 * Deliver one wake as a typed runtime frame to the target Instance's live
 * socket(s), without reading or writing any Channel message. Falls back to
 * reporting `unsupported` when the only matching socket predates the frame.
 */
export async function deliverAgentInboxWake(
  env: Env,
  input: {
    readonly channelId: string;
    readonly instanceId: string;
    readonly wake: AgentInboxWakeFrame;
  },
  dependencies: { cells?: readonly { fetch(request: Request): Promise<Response> }[] } = {},
): Promise<{ delivered: boolean; unsupported: boolean }> {
  let cells = dependencies.cells;
  if (!cells) {
    const { instanceOwnerUserIds } = await withPostgresMessageRequestScope(env,
      (scope) => postgresMessageLiveAudience(env, input.channelId, scope));
    cells = relayRuntimeCellsForOwners(env, instanceOwnerUserIds);
  }
  const results = await Promise.all(cells.map(async (runtime) => {
    try {
      const response = await runtime.fetch(new Request(
        `https://relay-runtime.internal${RELAY_RUNTIME_AGENT_INBOX_WAKE_PATH}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            channelId: input.channelId,
            instanceId: input.instanceId,
            wake: input.wake,
          }),
        },
      ));
      const body = await response.json().catch(() => undefined) as Record<string, unknown> | undefined;
      if (!response.ok || !body) return { delivered: false, unsupported: false };
      return { delivered: body.delivered === true, unsupported: body.unsupported === true };
    } catch {
      return { delivered: false, unsupported: false };
    }
  }));
  const delivered = results.some((result) => result.delivered);
  return {
    delivered,
    unsupported: !delivered && results.some((result) => result.unsupported),
  };
}
