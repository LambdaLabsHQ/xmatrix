import {
  PostgresAgentInboxRepository,
  type AgentInboxEntry,
  type AuthorityDatabase,
  type DatabasePlacementContext,
} from "@xmatrix/db";
import { AGENT_INBOX_INSTRUCTIONS, type AgentInstructionKind, extractAgentInboxWakeSpec, QUESTIONNAIRE_ANSWER_WAKE_KIND, sha256Hex } from "@xmatrix/protocol";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { relayRuntimeCellsForOwners } from "./relay-authority-locator";
import {
  postgresMessageLiveAudience,
  postgresMessageRoute,
  withPostgresMessageRequestScope,
} from "./postgres-message-authority";
import { questionnaireResumePrompt } from "./questionnaire-answer";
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
    statementTimeoutMs: 5_000,
    transactionTimeoutMs: 10_000,
    lockTimeoutMs: 2_000,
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

export interface DocumentCommentInboxEntry {
  readonly instanceId: string;
  readonly inboxId: string;
  readonly wake: AgentInboxWakeFrame;
}

/**
 * Durably enqueues one idempotent `data.agent_inbox` wake per addressed peer
 * instance for a committed Flow comment or reply before live/resting fanout.
 */
export async function persistDocumentCommentInboxWakes(
  env: Env,
  input: {
    readonly channelId: string;
    readonly commentId: string;
    readonly version: number;
    readonly anchorBlockId?: string;
    readonly targetInstanceIds: readonly string[];
    readonly body: string;
    readonly from: Record<string, unknown>;
    readonly interruptRequested: boolean;
    readonly steerAllowed: boolean;
    readonly sentAt?: string;
  },
  dependencies: { database?: AuthorityDatabase; placement?: DatabasePlacementContext } = {},
): Promise<{
  readonly placement: DatabasePlacementContext;
  readonly entries: readonly DocumentCommentInboxEntry[];
}> {
  const uniqueTargets = [...new Set(input.targetInstanceIds.map(id => id.trim()).filter(Boolean))];
  const requestId = `doc-comment-inbox:${input.commentId}:${input.version}`.slice(0, 200);
  const placement = await resolveAgentInboxPlacement(env, input.channelId, requestId, dependencies.placement);
  if (uniqueTargets.length === 0) return { placement, entries: [] };
  const repo = agentInboxRepository(env, dependencies);
  const createdAt = input.sentAt ?? new Date().toISOString();
  const entries = await Promise.all(uniqueTargets.map(async (instanceId): Promise<DocumentCommentInboxEntry> => {
    const digest = await sha256Hex(`${input.channelId}:${input.commentId}:${input.version}:${instanceId}`);
    const inboxId = `${AGENT_INBOX_INSTRUCTIONS.idPrefix}document-comment:${digest}`;
    const payload: Record<string, unknown> = {
      xmatrixProvenance: "system_fact",
      xmatrixDocumentCommentWake: {
        version: 1,
        commentId: input.commentId,
        commentVersion: input.version,
        targetInstanceId: instanceId,
        ...(input.anchorBlockId ? { anchorBlockId: input.anchorBlockId } : {}),
      },
      xmatrixDocumentCommentFrom: input.from,
      xmatrixDocumentCommentDelivery: {
        interruptRequested: input.interruptRequested,
        steerAllowed: input.steerAllowed,
      },
    };
    await repo.enqueue({
      requestId: `${requestId}:${instanceId}`.slice(0, 200),
      spaceId: placement.spaceId,
      channelId: input.channelId,
      inboxId,
      targetInstanceId: instanceId,
      wakeKind: "document-comment",
      ...(input.anchorBlockId ? { sourceBlockId: input.anchorBlockId } : {}),
      body: input.body,
      payload,
      createdAt,
      placement,
    });
    return {
      instanceId,
      inboxId,
      wake: agentInboxFrame({
        channelId: input.channelId,
        inboxId,
        wakeKind: "document-comment",
        sourceBlockId: input.anchorBlockId ?? null,
        body: input.body,
        payload,
        createdAt,
      }),
    };
  }));
  return { placement, entries };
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
  await Promise.all(entries.map(entry => deliverAgentInboxWakeOrResume(env, entry)));
  return inboxId;
}

export function inboxWakePrompt(entry: Pick<AgentInboxEntry, "wakeKind" | "payload" | "body">) {
  return entry.wakeKind === QUESTIONNAIRE_ANSWER_WAKE_KIND ? questionnaireResumePrompt(entry.payload) : entry.body;
}

export async function deliverAgentInboxWakeOrResume(env: Env,
  entry: Omit<AgentInboxEntry, "acknowledgedAt" | "spaceId">) {
  const { channelId, inboxId, targetInstanceId: instanceId } = entry;
  if (!instanceId) return false;
  const result = await deliverAgentInboxWake(env, { channelId, instanceId, wake: agentInboxFrame(entry) })
    .catch(() => ({ delivered: false }));
  const work = entry.wakeKind === QUESTIONNAIRE_ANSWER_WAKE_KIND ||
    AGENT_INBOX_INSTRUCTIONS.kinds[entry.wakeKind as AgentInstructionKind] === "work";
  if (!result.delivered && work) {
    const resumed = await wakeRestingInstances(env, {
      commandId: `agent-inbox:${inboxId}`.slice(0, 200), channelId, sourceMessageId: inboxId,
      targetInstanceId: instanceId, prompt: inboxWakePrompt(entry),
    });
    return resumed.woken.length > 0;
  }
  return result.delivered;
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
    readonly instanceOwnerUserIds?: readonly string[];
  },
  dependencies: { cells?: readonly { fetch(request: Request): Promise<Response> }[] } = {},
): Promise<{ delivered: boolean; unsupported: boolean }> {
  let cells = dependencies.cells;
  if (!cells) {
    const ownerIds = input.instanceOwnerUserIds?.length
      ? [...new Set(input.instanceOwnerUserIds)]
      : (await withPostgresMessageRequestScope(env,
          (scope) => postgresMessageLiveAudience(env, input.channelId, scope))).instanceOwnerUserIds;
    cells = relayRuntimeCellsForOwners(env, ownerIds);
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
