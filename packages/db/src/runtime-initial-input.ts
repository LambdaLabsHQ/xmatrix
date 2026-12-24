import { messagePublicationEvidence, type AgentRuntimeMessageSource } from "@xmatrix/protocol";
import type { DatabaseTransaction } from "./contracts.js";
import { CURRENT_SUMMON_SQL } from "./message-choice-source.js";
import { NORN_DELIVERY_SOURCE_SQL } from "./norn-program-constants.js";
import { queryOne } from "./space-members.js";

export interface InitialMessageSourceInput {
  spaceId: string;
  channelId: string;
  messageId: string;
  actorUserId: string;
  expectedInputVersion?: number;
  expectedBodyHash?: string;
}

export type InitialMessageAuthorKind = "user" | "agent" | "system";

export interface InitialMessageSourceRecord {
  source: AgentRuntimeMessageSource;
  inputVersion: number;
  authorKind?: InitialMessageAuthorKind;
}

function parseInitialMessageAuthorKind(value: unknown): InitialMessageAuthorKind | undefined {
  return value === "user" || value === "agent" || value === "system" ? value : undefined;
}

/** Caller has authorized Channel launch creation in this same transaction.
 * Accepts an unchanged original publication (v1, unedited) or a committed edit
 * (v2+) authorized for its author or current editor, and fails closed when an
 * expected input version or body hash no longer matches. */
export async function readInitialMessageSource(tx: DatabaseTransaction, input: InitialMessageSourceInput):
  Promise<InitialMessageSourceRecord | undefined> {
  const row = await queryOne(tx, "runtime_initial_message_source_v9", `SELECT
      message.entity_version,
      COALESCE(message.invocation_input_version,message.entity_version) AS input_version,
      message.body_hash,message.timeline_sequence,
      COALESCE(summoned_target.author_kind,message.author_kind) AS effective_author_kind
    FROM data.messages message
    LEFT JOIN data.messages summoned_target
      ON message.message_id LIKE 'xmatrix-summon:%'
      AND summoned_target.space_id=message.space_id
      AND summoned_target.channel_id=message.channel_id
      AND summoned_target.message_id=substring(message.message_id from 16)
      AND summoned_target.deleted_at IS NULL
      AND summoned_target.recalled_at IS NULL
    WHERE message.space_id=$1 AND message.channel_id=$2 AND message.message_id=$3
      AND message.deleted_at IS NULL AND message.recalled_at IS NULL
      AND ((COALESCE(message.invocation_input_version,message.entity_version)=1 AND message.edited_at IS NULL)
        OR COALESCE(message.invocation_input_version,message.entity_version)>1)
      AND ($5::bigint IS NULL OR COALESCE(message.invocation_input_version,message.entity_version)=$5)
      AND ($6::text IS NULL OR message.body_hash=$6)
      AND ((message.author_kind='user' AND message.author_id=$4
          AND (message.message_id NOT LIKE 'xmatrix-summon:%' OR ${CURRENT_SUMMON_SQL}))
        OR (message.agent_invocation_targets_json->>'editorUserId'=$4
          AND message.agent_invocation_targets_json->>'bodyHash'=message.body_hash
          AND message.agent_invocation_targets_json->>'entityVersion'=COALESCE(message.invocation_input_version,message.entity_version)::text)
        OR (message.author_kind='agent'
          AND EXISTS (SELECT 1 FROM data.instances author_instance
            JOIN data.run_agent_registrations author_run ON author_run.run_id=author_instance.run_id
            WHERE author_instance.instance_id=message.author_id
              AND author_run.space_id=$1 AND author_run.owner_user_id=$4))
        OR (message.author_kind='system' AND message.author_id='xmatrix' AND (${CURRENT_SUMMON_SQL} OR ${NORN_DELIVERY_SOURCE_SQL}))) LIMIT 1`,
    [input.spaceId, input.channelId, input.messageId, input.actorUserId,
      input.expectedInputVersion ?? null, input.expectedBodyHash ?? null]);
  if (!row) return undefined;
  const publication = messagePublicationEvidence({ entityVersion: Number(row.entity_version), bodyHash: row.body_hash });
  const sequence = Number(row.timeline_sequence);
  const inputVersion = Number(row.input_version ?? row.entity_version);
  if (!publication || !Number.isSafeInteger(sequence) || sequence <= 0 || !Number.isSafeInteger(inputVersion) || inputVersion <= 0) {
    return undefined;
  }
  const authorKind = parseInitialMessageAuthorKind(row.effective_author_kind);
  return {
    source: { ...publication, channelId: input.channelId, messageId: input.messageId, sequence },
    inputVersion,
    ...(authorKind ? { authorKind } : {}),
  };
}

export async function initialMessageSource(tx: DatabaseTransaction, input: InitialMessageSourceInput):
  Promise<AgentRuntimeMessageSource | undefined> {
  return (await readInitialMessageSource(tx, input))?.source;
}

/** Strip caller-supplied provenance before replay comparison or persistence. */
export function withInitialMessageSource(payload: Record<string, unknown>, source?: AgentRuntimeMessageSource): Record<string, unknown> {
  const context = payload.context && typeof payload.context === "object" && !Array.isArray(payload.context)
    ? payload.context as Record<string, unknown> : {};
  const { initialMessageSource: _untrusted, ...rest } = context;
  const { context: _context, ...base } = payload;
  const next = { ...rest, ...(source ? { initialMessageSource: source } : {}) };
  return { ...base, ...(Object.keys(next).length ? { context: next } : {}) };
}
