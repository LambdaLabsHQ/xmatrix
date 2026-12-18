import type { QueryResultRow } from "pg";
import { messagePublicationEvidence, type AgentRuntimeMessageSource } from "@xmatrix/protocol";
import type { DatabaseTransaction } from "./contracts.js";
import { messageChoiceSourceCurrentSql } from "./message-choice-source.js";
import { NORN_DELIVERY_SOURCE_SQL } from "./norn-program-constants.js";

export interface InitialMessageSourceInput {
  spaceId: string;
  channelId: string;
  messageId: string;
  actorUserId: string;
  expectedInputVersion?: number;
  expectedBodyHash?: string;
}

export interface InitialMessageSourceRecord {
  source: AgentRuntimeMessageSource;
  inputVersion: number;
}

/** Caller has authorized Channel launch creation in this same transaction.
 * Accepts an unchanged original publication (v1, unedited) or a committed edit
 * (v2+) authorized for its author or current editor, and fails closed when an
 * expected input version or body hash no longer matches. */
export async function readInitialMessageSource(tx: DatabaseTransaction, input: InitialMessageSourceInput):
  Promise<InitialMessageSourceRecord | undefined> {
  const row = (await tx.query<QueryResultRow>({ name: "runtime_initial_message_source_v7", text: `SELECT
      message.entity_version,
      COALESCE(message.invocation_input_version,message.entity_version) AS input_version,
      message.body_hash,message.timeline_sequence
    FROM data.messages message WHERE message.space_id=$1 AND message.channel_id=$2 AND message.message_id=$3
      AND message.deleted_at IS NULL AND message.recalled_at IS NULL
      AND ((COALESCE(message.invocation_input_version,message.entity_version)=1 AND message.edited_at IS NULL)
        OR COALESCE(message.invocation_input_version,message.entity_version)>1)
      AND ($5::bigint IS NULL OR COALESCE(message.invocation_input_version,message.entity_version)=$5)
      AND ($6::text IS NULL OR message.body_hash=$6)
      AND ((message.author_kind='user' AND message.author_id=$4)
        OR (message.agent_invocation_targets_json->>'editorUserId'=$4
          AND message.agent_invocation_targets_json->>'bodyHash'=message.body_hash
          AND message.agent_invocation_targets_json->>'entityVersion'=COALESCE(message.invocation_input_version,message.entity_version)::text)
        OR (message.author_kind='agent'
          AND EXISTS (SELECT 1 FROM data.instances author_instance
            JOIN data.run_agent_registrations author_run ON author_run.run_id=author_instance.run_id
            WHERE author_instance.instance_id=message.author_id
              AND author_run.space_id=$1 AND author_run.owner_user_id=$4))
        OR (message.author_kind='system' AND message.author_id='xmatrix' AND (EXISTS (SELECT 1
          FROM data.first_message_launch_choices choice WHERE choice.space_id=$1 AND choice.channel_id=$2
            AND $3='xmatrix-summon:'||choice.message_id AND choice.author_user_id=$4 AND choice.choice='start'
            AND ${messageChoiceSourceCurrentSql("choice")}) OR ${NORN_DELIVERY_SOURCE_SQL}))) LIMIT 1`,
    values: [input.spaceId, input.channelId, input.messageId, input.actorUserId,
      input.expectedInputVersion ?? null, input.expectedBodyHash ?? null], maxRows: 1 }))[0];
  if (!row) return undefined;
  const publication = messagePublicationEvidence({ entityVersion: Number(row.entity_version), bodyHash: row.body_hash });
  const sequence = Number(row.timeline_sequence);
  const inputVersion = Number(row.input_version ?? row.entity_version);
  if (!publication || !Number.isSafeInteger(sequence) || sequence <= 0 || !Number.isSafeInteger(inputVersion) || inputVersion <= 0) {
    return undefined;
  }
  return { source: { ...publication, channelId: input.channelId, messageId: input.messageId, sequence }, inputVersion };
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
