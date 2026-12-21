import {
  PostgresAgentInboxRepository,
  type AgentInboxEntry,
  type AuthorityDatabase,
  type DatabasePlacementContext,
} from "@xmatrix/db";
import { AGENT_INBOX_INSTRUCTIONS, extractAgentInboxWakeSpec, QUESTIONNAIRE_ANSWER_WAKE_KIND, sha256Hex } from "@xmatrix/protocol";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { relayRuntimeCellsForOwners } from "./relay-authority-locator";
import {
  postgresMessageLiveAudience,
  postgresMessageRoute,
  withPostgresMessageRequestScope,
} from "./postgres-message-authority";
import { wakeRestingInstances } from "./registration-launch-dispatch";
import type { Env } from "./types";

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

/** Each producer passes only Hub-authored metadata. Delivery and reconnect
 * consume the same stored body and metadata, including the App identity. */
export function agentInboxFrame(entry: Pick<AgentInboxEntry,
  "channelId" | "inboxId" | "wakeKind" | "sourceBlockId" | "payload" | "body" | "createdAt">): AgentInboxWakeFrame {
  const { channelId, inboxId, wakeKind, sourceBlockId, payload } = entry;
  return {
    type: "agent_inbox_wake", channelId, inboxId, wakeKind,
    ...(sourceBlockId ? { sourceBlockId } : {}),
    payload: wakeKind === QUESTIONNAIRE_ANSWER_WAKE_KIND ? payload :
      { body: entry.body, sentAt: entry.createdAt, metadata: payload },
  };
}

export async function issueAgentInstruction(env: Env, input: {
  channelId: string; actorUserId: string; key: string; body: string;
  metadata: Record<string, unknown>; sourceBlockId?: string;
  ownerUserId?: string; runId?: string;
}) {
  const spec = extractAgentInboxWakeSpec({ metadata: input.metadata, replyToMessageId: input.sourceBlockId });
  if (!spec || (!spec.targetInstanceId && spec.wakeKind !== "page-co-write")) {
    throw new Error("Missing Agent instruction target");
  }
  const { channelId } = input;
  const inboxId = AGENT_INBOX_INSTRUCTIONS.idPrefix + spec.wakeKind + ":" + await sha256Hex(input.key);
  const requestId = `agent-inbox:${inboxId}`;
  const placement = await resolveAgentInboxPlacement(env, channelId, requestId);
  const entries = await agentInboxRepository(env).issue({
    ...spec, channelId, inboxId, requestId, placement, spaceId: placement.spaceId,
    actorUserId: input.actorUserId, body: input.body, payload: input.metadata,
    ownerUserId: input.ownerUserId, runId: input.runId,
  });
  // A coordinator recheck can recover a transient relay failure while
  // the Run is still connected. Never reissue an acknowledged permit.
  if (!entries.length && spec.wakeKind === "capacity-retry" && spec.targetInstanceId) {
    entries.push(...await listPendingAgentInboxWakes(env, {
      requestId, placement, spaceId: placement.spaceId, channelId, instanceId: spec.targetInstanceId, inboxId,
    }));
  }
  // A failed socket delivery leaves a durable pending entry. Only actual
  // work starts a resting Run. Its initial prompt carries this same id.
  await Promise.all(entries.map(async entry => {
    const instanceId = entry.targetInstanceId!;
    const result = await deliverAgentInboxWake(env, { channelId, instanceId, wake: agentInboxFrame(entry) })
      .catch(() => ({ delivered: false }));
    if (!result.delivered && AGENT_INBOX_INSTRUCTIONS.kinds[spec.wakeKind] === "work") {
      await wakeRestingInstances(env, {
        commandId: requestId, channelId, sourceMessageId: inboxId, targetInstanceId: instanceId, prompt: entry.body,
      });
    }
  }));
  return inboxId;
}

export async function currentInboxCoWrite(env: Env, channelId: string) {
  const requestId = `agent-co-write:${crypto.randomUUID()}`;
  const placement = await resolveAgentInboxPlacement(env, channelId, requestId);
  return agentInboxRepository(env).coWriteState({ placement, requestId, channelId });
}

export async function listPendingAgentInboxWakes(
  env: Env,
  input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
    readonly instanceId: string;
    readonly limit?: number;
    readonly inboxId?: string;
    readonly afterInboxId?: string;
    readonly placement?: DatabasePlacementContext;
  },
  dependencies: { database?: AuthorityDatabase; listPending?: (entry: Parameters<PostgresAgentInboxRepository["listPendingForInstance"]>[0]) => Promise<AgentInboxEntry[]> } = {},
): Promise<AgentInboxEntry[]> {
  if (dependencies.listPending) return dependencies.listPending(input);
  const placement = await resolveAgentInboxPlacement(env, input.channelId, input.requestId, input.placement);
  return agentInboxRepository(env, dependencies).listPendingForInstance({ ...input, placement });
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
  if (dependencies.acknowledge) return dependencies.acknowledge(input);
  const placement = await resolveAgentInboxPlacement(env, input.channelId, input.requestId, input.placement);
  return agentInboxRepository(env, dependencies).acknowledge({ ...input, placement });
}

/**
 * Route a wake to the target Instance. The socket adapter selects the wire
 * format and an undelivered wake remains pending for reconnect.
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
