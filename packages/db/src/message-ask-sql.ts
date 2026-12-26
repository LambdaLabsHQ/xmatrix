import {
  FIRST_MESSAGE_LAUNCH_HOLD_LIMIT_MS,
  XMATRIX_AI_REPLY_MESSAGE_KIND,
  digestCanonicalCloneCborV1,
  hasXMatrixAiMention,
  parseConnectorInvocation,
  parseMessageInteraction,
  type SerializedMessageAsk,
} from "@xmatrix/protocol";
import type { QueryResultRow } from "pg";
import { channelCapabilityPredicate } from "./channel-capability-policy.js";
import type { DatabaseTransaction } from "./contracts.js";
import { FIRST_MESSAGE_SUMMON_PENDING_SQL } from "./first-message-launch-choice.js";

/** Conservative receipt: a message with a recipient or an interpretation owner
 * never becomes a new launch. In particular this does not resume stopped Agents. */
function messageCanOfferAsk(body: string): boolean {
  const plan = parseMessageInteraction(body);
  return !parseConnectorInvocation(body) && !hasXMatrixAiMention(body) && !plan.refused && !plan.stop && !plan.controls.length &&
    !plan.reborn.length && !plan.handoff.length && !plan.launches.length && !plan.mentions.length;
}

// Live delivery and #952 retain ownership even while their transport is offline.
// The reply key is unique. Check visibility in the scalar result so a missing
// reply cannot turn into a scan of the live timeline for each source message.
export const MESSAGE_ASK_RECEIVER_SQL = `EXISTS (SELECT 1 FROM data.instances i WHERE i.channel_id=m.channel_id
  AND (i.status IN ('online','busy','idle') OR i.rest_state IN ('sleeping','interrupted')))
  OR EXISTS (SELECT 1 FROM data.runs r WHERE r.channel_id=m.channel_id AND r.status IN ('starting','running'))
  OR m.agent_invocation_targets_json IS NOT NULL
  OR COALESCE((SELECT ai_reply.channel_id=m.channel_id AND ai_reply.message_kind='${XMATRIX_AI_REPLY_MESSAGE_KIND}'
    AND ai_reply.recalled_at IS NULL AND ai_reply.deleted_at IS NULL
    FROM data.messages ai_reply WHERE ai_reply.space_id=m.space_id
    AND ai_reply.message_id=left('xmatrix-ai:' || m.message_id, 200)), FALSE)
  OR EXISTS (SELECT 1 FROM data.message_attention a WHERE a.space_id=m.space_id AND a.channel_id=m.channel_id
    AND a.message_id=m.message_id AND a.subject_id LIKE 'user:%' AND a.kind IN ('mention','reply','broadcast'))`;

// The first-message decision owns a new unnamed conversation from append,
// including the gap before its row is inserted. A failed undecided reading
// may be explicitly claimed; a decision of none is never reopened.
const FIRST_MESSAGE_CHANNEL_SQL = `c.metadata_json->>'welcome' IS DISTINCT FROM 'true'
  AND (c.metadata_json->>'autoName' IS NOT DISTINCT FROM 'true'
    OR COALESCE(c.metadata_json->>'fromPageId','')<>''
    OR (COALESCE(c.metadata_json->>'fromChannelId','')<>'' AND COALESCE(c.metadata_json->>'fromMessageId','')<>''))`;
const DECISION_OWNS_SQL = `EXISTS (SELECT 1 FROM data.first_message_launch_choices choice
    WHERE choice.channel_id=m.channel_id AND choice.message_id=m.message_id
      AND (choice.choice IS NOT NULL OR choice.failure_code IS NULL))
  OR (m.timeline_sequence=1 AND ${FIRST_MESSAGE_CHANNEL_SQL}
    AND NOT EXISTS (SELECT 1 FROM data.first_message_launch_choices failed
      WHERE failed.channel_id=m.channel_id AND failed.message_id=m.message_id AND failed.failure_code IS NOT NULL))`;

// A pending summon already owns the Channel's startup, before a Run exists.
// Keep the append witness: if that startup fails, a later explicit Ask is
// still possible. Only current choices and their admission are suppressed.
export const MESSAGE_ASK_OTHER_STARTUP_SQL = `EXISTS (SELECT 1 FROM data.first_message_launch_choices choice
    WHERE choice.space_id=m.space_id AND choice.channel_id=m.channel_id AND choice.message_id<>m.message_id
      AND ${FIRST_MESSAGE_SUMMON_PENDING_SQL})
  OR (${FIRST_MESSAGE_CHANNEL_SQL} AND EXISTS (SELECT 1 FROM data.messages first
    WHERE first.space_id=m.space_id AND first.channel_id=m.channel_id AND first.timeline_sequence=1 AND first.message_id<>m.message_id
      AND first.author_kind IN ('user','agent') AND first.message_kind='xmatrix.message.text'
      AND first.edited_at IS NULL AND first.recalled_at IS NULL AND first.deleted_at IS NULL
      AND first.sent_at>clock_timestamp()-make_interval(secs => ${FIRST_MESSAGE_LAUNCH_HOLD_LIMIT_MS / 1000})
      AND NOT EXISTS (SELECT 1 FROM data.first_message_launch_choices choice
        WHERE choice.channel_id=first.channel_id AND choice.message_id=first.message_id)))`;

export const MESSAGE_ASK_LIVE_SQL = `ask.commit_certified IS TRUE
  AND m.author_kind='user' AND ask.body_hash=m.body_hash
  AND ask.input_version=COALESCE(m.invocation_input_version,m.entity_version)
  AND m.edited_at IS NULL AND m.recalled_at IS NULL AND m.deleted_at IS NULL`;

/** Caller owns the canonical Human append and Channel lock in this transaction.
 * Evidence commits atomically with the publication; post-commit cannot invent it.
 * An absent witness or an older uncertified row remains unknown. */
export async function recordMessageAskAtAppend(tx: DatabaseTransaction, input: {
  spaceId: string; channelId: string; messageId: string; actorUserId: string; body: string;
}): Promise<void> {
  if (!messageCanOfferAsk(input.body)) return;
  const hash = await digestCanonicalCloneCborV1(input.body);
  await tx.query({
    name: "message_ask_append_witness_v1", text: `INSERT INTO data.message_asks
      (space_id,channel_id,message_id,author_user_id,input_version,body_hash,commit_certified)
      SELECT m.space_id,m.channel_id,m.message_id,m.author_id,COALESCE(m.invocation_input_version,m.entity_version),m.body_hash,TRUE
      FROM data.messages m JOIN data.channels c USING (space_id,channel_id)
      WHERE m.space_id=$1 AND m.channel_id=$2 AND m.message_id=$3 AND m.author_kind='user' AND m.author_id=$4
        AND m.message_kind='xmatrix.message.text' AND m.body_hash=$5
        AND ($6::boolean OR COALESCE(jsonb_array_length(m.attachments_json),0)>0)
        AND m.edited_at IS NULL AND m.recalled_at IS NULL AND m.deleted_at IS NULL
        AND m.sent_at>clock_timestamp()-interval '1 minute'
        AND NOT (${MESSAGE_ASK_RECEIVER_SQL})
      ON CONFLICT (channel_id,message_id) DO NOTHING`,
    values: [input.spaceId, input.channelId, input.messageId, input.actorUserId, hash, !!input.body.trim()], maxRows: 0,
  });
}

export function messageAsksSelectSql(channelParam: string, messageIdsParam: string, actorParam: string): string {
  // Keep the unique source lookup inside LIMIT. With stale statistics the
  // author and visibility filters can otherwise drive a scan per requested ID.
  return `SELECT ask.message_id,
      NOT (${MESSAGE_ASK_RECEIVER_SQL}) AND NOT (${DECISION_OWNS_SQL}) AND NOT (${MESSAGE_ASK_OTHER_STARTUP_SQL}) AND
      ${channelCapabilityPredicate({ capability: "runtime_new_work", channelAlias: "c", principalKindSql: "'user'", principalIdSql: actorParam })}
      AS can_ask FROM data.message_asks ask
    JOIN LATERAL (
      SELECT space_id,channel_id,message_id,author_id,author_kind,body_hash,invocation_input_version,entity_version,
        edited_at,recalled_at,deleted_at,timeline_sequence,agent_invocation_targets_json
      FROM data.messages WHERE space_id=ask.space_id AND message_id=ask.message_id LIMIT 1
    ) m USING (space_id,channel_id,message_id) JOIN data.channels c USING (space_id,channel_id)
    WHERE ask.channel_id=${channelParam} AND ask.message_id=ANY(${messageIdsParam}::text[]) AND ask.author_user_id=${actorParam}
      AND m.author_id=${actorParam} AND ${MESSAGE_ASK_LIVE_SQL}
      ORDER BY ask.message_id LIMIT 100`;
}

export function serializeMessageAsk(channelId: string, row: QueryResultRow): SerializedMessageAsk {
  return { channelId, messageId: String(row.message_id), state: "unaddressed", canAsk: row.can_ask === true };
}
