import {
  WORKING_PRESENCE_OBJECT_MAX_CHARS,
  isPlainRecord,
  type AgentRuntimeWaiting,
  type WorkingPresenceWaitingOn,
} from "@xmatrix/protocol";
import { createPostgresAuthorityDatabase } from "../postgres-authority-fleet";
import { postgresMessageRoute } from "../postgres-message-authority";
import { runtimeDirectory } from "../runtime-repository";
import type { Env } from "../types";

export interface AgentWaitingCardSignal {
  /** Delivery or card message id to anchor the working cursor to. */
  blockId?: string;
  /** Authenticated user id when the card is addressed to a specific person. */
  userId?: string;
  /** Target live instance id or `@agent:N` handle when delegated to another Agent. */
  agentId?: string;
  /** Already-sanitized single-line summary (e.g. card headline or connector action). */
  object?: string;
}

export interface AgentWaitingMentionSignal {
  blockId?: string;
  userId?: string;
  agentId?: string;
  object?: string;
}

export interface AgentWaitingCiSignal {
  /** `github:issue:<owner>/<repo>#<n>` or `github:run:<owner>/<repo>#<id>`. */
  sourceRef: string;
  sourceKind: "issue" | "workflow_run";
}

export interface AgentWaitingSignals {
  pendingCards?: readonly AgentWaitingCardSignal[];
  pendingWaits?: readonly AgentWaitingMentionSignal[];
  ciSubscriptions?: readonly AgentWaitingCiSignal[];
}

export interface AgentWaitingResolution {
  waitingOn: WorkingPresenceWaitingOn;
  blockId?: string;
  object?: string;
}

const CONTROL_CHAR = /\p{Cc}/gu;

function compactSingleLine(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const firstLine = value
    .split(/\r?\n/u)
    .map((line) => line.replace(CONTROL_CHAR, " ").trim())
    .find((line) => line.length > 0);
  if (!firstLine) return undefined;
  return [...firstLine].slice(0, WORKING_PRESENCE_OBJECT_MAX_CHARS).join("");
}

function formatCiSubscription(signal: AgentWaitingCiSignal): { id: string; object: string } {
  const ref = signal.sourceRef.trim();
  if (signal.sourceKind === "workflow_run") {
    const match = /^github:run:([^#]+)#(\d+)$/iu.exec(ref);
    if (match) {
      return { id: `${match[1]}#run-${match[2]}`, object: `CI run #${match[2]}` };
    }
    return { id: ref, object: "CI workflow" };
  }
  const match = /^github:issue:([^#]+)#(\d+)$/iu.exec(ref);
  if (match) {
    return { id: `${match[1]}#${match[2]}`, object: `PR #${match[2]}` };
  }
  return { id: ref, object: "CI" };
}

/**
 * Resolves structured `waitingOn` for an Agent Run from Hub authority signals:
 *   1. Open approval / question / confirm card addressed to a specific user → `{ kind: "user", id }`
 *   2. Open Space-admin approval card (no single user id) → `{ kind: "user" }`
 *   3. Open `⟦say wait⟧` / delegated card naming an Agent Instance → `{ kind: "agent", id }`
 *   4. Open `⟦say wait⟧` naming a person → `{ kind: "user", id }`
 *   5. Active GitHub PR or workflow run subscription on the Channel → `{ kind: "ci", id }`
 *
 * Returns `undefined` when no structured signal exists, letting `workingPresenceFromRuntimeWaiting`
 * fall back to its label heuristic as a last resort.
 */
export function resolveAgentWaitingPresence(
  signals: AgentWaitingSignals,
  activeMessageId?: string,
): AgentWaitingResolution | undefined {
  const cards = signals.pendingCards ?? [];
  const userCard = cards.find((card) => Boolean(card.userId));
  if (userCard?.userId) {
    const object = compactSingleLine(userCard.object);
    return {
      waitingOn: { kind: "user", id: userCard.userId },
      ...(userCard.blockId ?? activeMessageId ? { blockId: userCard.blockId ?? activeMessageId } : {}),
      ...(object ? { object } : {}),
    };
  }

  const adminCard = cards.find((card) => !card.agentId);
  if (adminCard) {
    const object = compactSingleLine(adminCard.object);
    return {
      waitingOn: { kind: "user" },
      ...(adminCard.blockId ?? activeMessageId ? { blockId: adminCard.blockId ?? activeMessageId } : {}),
      ...(object ? { object } : {}),
    };
  }

  const waits = signals.pendingWaits ?? [];
  const agentWait = waits.find((wait) => Boolean(wait.agentId))
    ?? cards.find((card) => Boolean(card.agentId));
  if (agentWait?.agentId) {
    const object = compactSingleLine(agentWait.object);
    return {
      waitingOn: { kind: "agent", id: agentWait.agentId },
      ...(agentWait.blockId ?? activeMessageId ? { blockId: agentWait.blockId ?? activeMessageId } : {}),
      ...(object ? { object } : {}),
    };
  }

  const userWait = waits.find((wait) => Boolean(wait.userId));
  if (userWait?.userId) {
    const object = compactSingleLine(userWait.object);
    return {
      waitingOn: { kind: "user", id: userWait.userId },
      ...(userWait.blockId ?? activeMessageId ? { blockId: userWait.blockId ?? activeMessageId } : {}),
      ...(object ? { object } : {}),
    };
  }

  const ciSub = (signals.ciSubscriptions ?? []).find(
    (sub) => sub.sourceKind === "workflow_run" || sub.sourceKind === "issue",
  );
  if (ciSub) {
    const formatted = formatCiSubscription(ciSub);
    return {
      waitingOn: { kind: "ci", id: formatted.id },
      ...(activeMessageId ? { blockId: activeMessageId } : {}),
      object: formatted.object,
    };
  }

  return undefined;
}

/** Extracts the first addressed Agent Instance target from `data.messages.agent_invocation_targets_json`. */
export function extractWaitingAgentTarget(rawTargetsJson: unknown): { id: string; label?: string } | undefined {
  if (!isPlainRecord(rawTargetsJson) || !Array.isArray(rawTargetsJson.targets)) return undefined;
  for (const entry of rawTargetsJson.targets) {
    if (!isPlainRecord(entry)) continue;
    const instanceId = typeof entry.instanceId === "string" && entry.instanceId.trim() ? entry.instanceId.trim() : undefined;
    const agentName = typeof entry.agentName === "string" && entry.agentName.trim() ? entry.agentName.trim() : undefined;
    const ordinal = typeof entry.channelInstanceId === "string" && entry.channelInstanceId.trim()
      ? entry.channelInstanceId.trim()
      : undefined;
    const label = agentName && ordinal ? `@${agentName}:${ordinal}` : agentName ? `@${agentName}` : undefined;
    if (instanceId) return { id: instanceId, ...(label ? { label } : {}) };
    if (agentName && ordinal) return { id: `${agentName}:${ordinal}`, ...(label ? { label } : {}) };
    const agentId = typeof entry.agentId === "string" && entry.agentId.trim() ? entry.agentId.trim() : undefined;
    if (agentId) return { id: agentId, ...(label ? { label } : {}) };
  }
  return undefined;
}

/** Reads live Hub authority signals (pending cards, `⟦say wait⟧`, PR/workflow subscriptions) for a waiting Run. */
export async function readAgentWaitingResolution(
  env: Env,
  input: {
    spaceId: string;
    channelId: string;
    runId: string;
    agentId: string;
    instanceId: string;
    waiting: AgentRuntimeWaiting;
    activeMessageId?: string;
  },
): Promise<AgentWaitingResolution | undefined> {
  const requestId = `working-presence-waiting:${input.instanceId}:${crypto.randomUUID()}`;
  const pendingCards: AgentWaitingCardSignal[] = [];
  const pendingWaits: AgentWaitingMentionSignal[] = [];
  const ciSubscriptions: AgentWaitingCiSignal[] = [];

  try {
    const database = createPostgresAuthorityDatabase(env, {
      applicationName: "xmatrix-working-presence-waiting",
      statementTimeoutMs: 3_000,
      transactionTimeoutMs: 5_000,
      lockTimeoutMs: 1_500,
    });
    const placement = await postgresMessageRoute(env, input.channelId, requestId, { database });

    await database.transaction(
      { requestId, operation: "working-presence.waiting-signals" },
      async (tx) => {
        const nornRows = await tx.query<{
          delivery_message_id: string | null;
          holder: string | null;
          instance_id: string | null;
          text: string | null;
          holder_user_id: string | null;
        }>({
          name: "working_presence_norn_waiting_v1",
          text: `SELECT r.delivery_message_id, r.holder, r.instance_id,
              p.ledger_json->'requests'->r.request_id->>'text' AS text,
              (SELECT substring(a.subject_id FROM 6)
                 FROM data.message_attention a
                WHERE a.space_id = r.space_id AND a.channel_id = r.channel_id
                  AND a.message_id = r.delivery_message_id
                  AND a.subject_id LIKE 'user:%'
                ORDER BY a.awaiting_response DESC NULLS LAST, a.subject_id
                LIMIT 1) AS holder_user_id
            FROM data.norn_requests r
            JOIN data.norn_programs p
              ON p.space_id = r.space_id AND p.program_id = r.program_id
           WHERE r.space_id = $1 AND r.channel_id = $2
             AND r.settled_at IS NULL
             AND p.author_kind = 'agent' AND p.author_id = $3
           ORDER BY r.created_at DESC LIMIT 8`,
          values: [placement.spaceId, input.channelId, input.instanceId],
          maxRows: 8,
        });
        for (const row of nornRows) {
          const blockId = row.delivery_message_id?.trim() || undefined;
          const summary = compactSingleLine(row.text ?? undefined);
          if (row.holder_user_id?.trim()) {
            pendingCards.push({
              userId: row.holder_user_id.trim(),
              ...(blockId ? { blockId } : {}),
              ...(summary ? { object: summary } : {}),
            });
          } else if (row.instance_id?.trim()) {
            pendingWaits.push({
              agentId: row.instance_id.trim(),
              ...(blockId ? { blockId } : {}),
              ...(row.holder?.trim() ? { object: row.holder.trim() } : summary ? { object: summary } : {}),
            });
          } else if (row.holder?.trim().startsWith("@") && row.holder.includes(":")) {
            pendingWaits.push({
              agentId: row.holder.trim().slice(1),
              ...(blockId ? { blockId } : {}),
              object: row.holder.trim(),
            });
          }
        }

        const waitRows = await tx.query<{
          message_id: string;
          subject_id: string;
          agent_invocation_targets_json: unknown;
        }>({
          name: "working_presence_message_waits_v2",
          text: `SELECT m.message_id, a.subject_id, m.agent_invocation_targets_json
            FROM data.message_attention a
            JOIN data.messages m
              ON m.space_id = a.space_id AND m.channel_id = a.channel_id AND m.message_id = a.message_id
           WHERE a.space_id = $1 AND a.channel_id = $2
             AND a.awaiting_response = TRUE
             AND m.container_kind = 'channel'
             AND m.recalled_at IS NULL AND m.deleted_at IS NULL
             AND m.author_kind = 'agent'
             AND (m.origin_run_id = $3 OR m.author_id = $4)
           ORDER BY a.timeline_sequence DESC LIMIT 8`,
          values: [placement.spaceId, input.channelId, input.runId, input.agentId],
          maxRows: 8,
        });
        for (const row of waitRows) {
          const agentTarget = extractWaitingAgentTarget(row.agent_invocation_targets_json);
          if (agentTarget) {
            pendingWaits.push({
              blockId: row.message_id,
              agentId: agentTarget.id,
              ...(agentTarget.label ? { object: agentTarget.label } : {}),
            });
          }
          if (row.subject_id.startsWith("user:")) {
            pendingWaits.push({
              blockId: row.message_id,
              userId: row.subject_id.slice(5),
            });
          } else if (row.subject_id.startsWith("agent:") && !agentTarget) {
            pendingWaits.push({
              blockId: row.message_id,
              agentId: row.subject_id.slice(6),
            });
          }
        }
      },
    );
  } catch (error) {
    console.warn("Could not read shard waiting signals for working presence", {
      errorCode: error instanceof Error ? error.name : "unknown",
    });
  }

  // Pending connector action approvals (Space admin approvals) and active GitHub CI subscriptions.
  if (pendingCards.length === 0) {
    try {
      const dir = runtimeDirectory(env);
      await dir.transaction(
        { requestId: `${requestId}:dir`, operation: "working-presence.directory-signals" },
        async (tx) => {
          const approvalRows = await tx.query<{ provider_id: string; action_id: string }>({
            name: "working_presence_connector_approvals_v1",
            text: `SELECT provider_id, action_id
              FROM data.app_connector_action_requests
             WHERE space_id = $1 AND channel_id = $2
               AND status = 'pending' AND expires_at > now()
             ORDER BY created_at DESC LIMIT 1`,
            values: [input.spaceId, input.channelId],
            maxRows: 1,
          });
          const firstApproval = approvalRows[0];
          if (firstApproval) {
            pendingCards.push({ object: `${firstApproval.provider_id} · ${firstApproval.action_id}` });
          }

          if (pendingCards.length === 0 && pendingWaits.length === 0) {
            const subRows = await tx.query<{ source_kind: string; source_ref: string }>({
              name: "working_presence_github_subs_v1",
              text: `SELECT r.source_kind, lower(r.source_ref) AS source_ref
                FROM data.app_source_relations r
                JOIN data.app_connector_connections c
                  ON c.connection_id = r.connection_id AND c.space_id = r.space_id
               WHERE r.space_id = $1 AND r.channel_id = $2
                 AND c.provider_id = 'github' AND c.status = 'configured'
                 AND r.source_kind IN ('workflow_run', 'issue')
               ORDER BY r.created_at DESC LIMIT 4`,
              values: [input.spaceId, input.channelId],
              maxRows: 4,
            });
            for (const row of subRows) {
              if (row.source_kind === "workflow_run" || row.source_kind === "issue") {
                ciSubscriptions.push({ sourceKind: row.source_kind, sourceRef: row.source_ref });
              }
            }
          }
        },
      );
    } catch (error) {
      console.warn("Could not read directory waiting signals for working presence", {
        errorCode: error instanceof Error ? error.name : "unknown",
      });
    }
  }

  return resolveAgentWaitingPresence({ pendingCards, pendingWaits, ciSubscriptions }, input.activeMessageId);
}
