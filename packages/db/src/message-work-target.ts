import type { QueryResultRow } from "pg";
import {
  TERMINAL_RUN_STATUS_SQL,
  canonicalMentionToken,
  filterOperationalMentions,
  mentionAddressTokens,
  scanMentionAddresses,
  utf8ByteLength,
} from "@xmatrix/protocol";
import type { DatabaseTransaction } from "./contracts.js";
import { channelCapabilityPredicate } from "./channel-capability-policy.js";

/**
 * Authoritative single-Agent work target decided at message append time for a
 * normal Human or Agent message with no explicit Agent `@` address and no
 * broadcast (`@all`).
 *
 * - `bypass`: the message operationally mentions a Channel Agent by its bare
 *   name (e.g. `@claude`), so existing mention/launch behavior stays intact.
 * - `live`: deliver `work` only to `targetInstanceId`; all other live peers
 *   receive `context`, and no resting instances are woken.
 * - `resting`: no live target was chosen (or the replied-to Agent is resting);
 *   wake only `targetInstanceId` and keep live peers as `context`.
 * - `none`: wake no Agent at all (`@person`-only, unmentioned Agent message
 *   without an eligible Agent reply, or no eligible candidates).
 */
export type ResolvedMessageWorkTarget =
  | { mode: "bypass" }
  | { mode: "live"; targetInstanceId: string }
  | { mode: "resting"; targetInstanceId: string }
  | { mode: "none"; targetInstanceId: null };

export interface MessageWorkTargetInput {
  spaceId: string;
  channelId: string;
  body: string;
  senderKind: "user" | "agent";
  senderInstanceId?: string;
  replyToMessageId?: string;
}

const LIVE_ELIGIBLE_SQL = `i.status IN ('online','idle','busy')
  AND r.status IN ('starting','running')
  AND r.metadata_json->'stopRequest' IS NULL
  AND r.metadata_json->'executionCancellation' IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM data.registration_stop_intents s
    WHERE s.run_id = r.run_id AND s.state = 'pending'
  )`;

const RESTING_ELIGIBLE_SQL = `i.status = 'offline'
  AND i.rest_state IN ('sleeping','interrupted')
  AND r.status IN (${TERMINAL_RUN_STATUS_SQL})
  AND NOT EXISTS (
    SELECT 1 FROM data.registration_stop_intents s
    WHERE s.run_id = r.run_id AND s.state = 'pending'
  )`;

interface MentionNameRow extends QueryResultRow {
  kind: string;
  name: string | null;
  handle: string | null;
}

interface ReplyTargetRow extends QueryResultRow {
  author_kind: string;
  author_instance_id: string | null;
  origin_channel_id: string | null;
}

interface TargetEligibilityRow extends QueryResultRow {
  instance_id: string;
  is_live_eligible: boolean;
  is_resting_eligible: boolean;
}

interface CandidateRow extends QueryResultRow {
  instance_id: string;
}

/**
 * Classifies bare `@name` operational mentions in `body` against the Channel's
 * readable Humans and active/resting Agents. An explicit `@name:N` or broadcast
 * (`@all`) is already handled before this resolver runs.
 */
async function classifyBareMentions(
  transaction: DatabaseTransaction,
  input: Pick<MessageWorkTargetInput, "spaceId" | "channelId" | "body">,
): Promise<"agent" | "human" | "none"> {
  if (!/[@＠]/u.test(input.body) || utf8ByteLength(input.body) > 64 * 1024) return "none";
  const rows = await transaction.query<MentionNameRow>({
    name: "message_work_target_mention_names_v1",
    text: `SELECT 'user'::text AS kind,
        COALESCE(NULLIF(h.name,''), m.display_name, '') AS name, h.handle
      FROM data.channels c
      JOIN data.space_members m ON m.space_id = c.space_id
      LEFT JOIN control.auth_users h ON h.id = m.user_id
     WHERE c.space_id = $1 AND c.channel_id = $2
       AND ${channelCapabilityPredicate({
         capability: "message_content_read",
         channelAlias: "c",
         principalKindSql: "'user'",
         principalIdSql: "m.user_id",
       })}
    UNION ALL
    SELECT 'agent'::text AS kind,
        COALESCE(NULLIF(registration.display_name,''), registration.harness) AS name,
        registration.harness AS handle
      FROM data.space_agent_registrations registration
     WHERE registration.space_id = $1
    LIMIT 2000`,
    values: [input.spaceId, input.channelId],
    maxRows: 2000,
  });
  const agentTokens = new Set<string>();
  const humanTokens = new Set<string>();
  for (const row of rows) {
    const bucket = row.kind === "agent" ? agentTokens : humanTokens;
    for (const raw of [row.name, row.handle]) {
      const token = canonicalMentionToken(raw ?? "");
      if (token) bucket.add(token);
    }
  }
  const tokens = mentionAddressTokens([...agentTokens, ...humanTokens]);
  if (tokens.length === 0) return "none";
  let hasHuman = false;
  for (const match of filterOperationalMentions(input.body, scanMentionAddresses(input.body, tokens))) {
    if (/^[:：]\d/u.test(input.body.slice(match.start + 1 + match.token.length))) continue;
    if (agentTokens.has(match.token)) return "agent";
    if (humanTokens.has(match.token)) hasHuman = true;
  }
  return hasHuman ? "human" : "none";
}

/**
 * Resolves the single authoritative Agent Instance (or none) that should take
 * an unaddressed Channel message as `work`. Runs inside the append preflight
 * transaction so live delivery across every owner cell and reconnect catch-up
 * read the exact same immutable decision.
 */
export async function resolveMessageWorkTarget(
  transaction: DatabaseTransaction,
  input: MessageWorkTargetInput,
): Promise<ResolvedMessageWorkTarget> {
  const bareMention = await classifyBareMentions(transaction, input);
  if (bareMention === "agent") return { mode: "bypass" };
  if (bareMention === "human") return { mode: "none", targetInstanceId: null };

  // Priority 1: explicit reply to an Agent's block in this Channel targets
  // that author Instance directly (whether live+busy or resting), for both
  // Human and Agent senders, except when replying to oneself.
  if (input.replyToMessageId) {
    const replied = (await transaction.query<ReplyTargetRow>({
      name: "message_work_target_reply_author_v1",
      text: `SELECT m.author_kind,
          COALESCE(NULLIF(m.preview_json->'senderSnapshot'->>'instanceId', ''), m.author_id) AS author_instance_id,
          m.origin_channel_id
        FROM data.messages m
       WHERE m.space_id = $1 AND m.channel_id = $2 AND m.message_id = $3
         AND m.deleted_at IS NULL
       LIMIT 1`,
      values: [input.spaceId, input.channelId, input.replyToMessageId],
      maxRows: 1,
    }))[0];
    const repliedInstanceId = replied?.author_kind === "agent" &&
      (!replied.origin_channel_id || replied.origin_channel_id === input.channelId)
      ? String(replied.author_instance_id ?? "").trim()
      : "";
    if (repliedInstanceId && repliedInstanceId !== input.senderInstanceId) {
      const target = (await transaction.query<TargetEligibilityRow>({
        name: "message_work_target_reply_eligibility_v1",
        text: `SELECT i.instance_id,
            (${LIVE_ELIGIBLE_SQL}) AS is_live_eligible,
            (${RESTING_ELIGIBLE_SQL}) AS is_resting_eligible
          FROM data.instances i
          JOIN data.runs r ON r.run_id = i.run_id AND r.channel_id = i.channel_id
         WHERE i.channel_id = $1 AND i.instance_id = $2
         LIMIT 1`,
        values: [input.channelId, repliedInstanceId],
        maxRows: 1,
      }))[0];
      if (target?.is_live_eligible === true) {
        return { mode: "live", targetInstanceId: String(target.instance_id) };
      }
      if (target?.is_resting_eligible === true) {
        return { mode: "resting", targetInstanceId: String(target.instance_id) };
      }
    }
  }

  // Unmentioned Agent messages never wake peer Agents unless Priority 1 matched.
  if (input.senderKind === "agent") {
    return { mode: "none", targetInstanceId: null };
  }

  // Priority 2 & 3 (Human sender): pick one live Instance — idle with most
  // recently completed turn first, then idle without completed turns, then
  // most recently active busy Instance.
  const live = (await transaction.query<CandidateRow>({
    name: "message_work_target_live_candidate_v1",
    text: `WITH live_candidates AS (
      SELECT i.instance_id,
        i.updated_at,
        i.channel_instance_id,
        (i.status IN ('online','idle')
          AND NOT EXISTS (
            SELECT 1 FROM data.agent_message_executions active_exec
            WHERE active_exec.channel_id = i.channel_id
              AND active_exec.instance_id = i.instance_id
              AND active_exec.state IN ('accepted','running')
          )) AS is_idle,
        (SELECT MAX(done_exec.finished_at_millis)
          FROM data.agent_message_executions done_exec
          WHERE done_exec.channel_id = i.channel_id
            AND done_exec.instance_id = i.instance_id
            AND done_exec.state = 'completed') AS last_completed_ms,
        (SELECT MAX(any_exec.updated_at_millis)
          FROM data.agent_message_executions any_exec
          WHERE any_exec.channel_id = i.channel_id
            AND any_exec.instance_id = i.instance_id) AS last_exec_updated_ms
      FROM data.instances i
      JOIN data.runs r ON r.run_id = i.run_id AND r.channel_id = i.channel_id
     WHERE i.channel_id = $1
       AND (${LIVE_ELIGIBLE_SQL})
    )
    SELECT instance_id
      FROM live_candidates
     ORDER BY
       CASE
         WHEN is_idle AND last_completed_ms IS NOT NULL THEN 0
         WHEN is_idle THEN 1
         ELSE 2
       END ASC,
       CASE
         WHEN is_idle AND last_completed_ms IS NOT NULL THEN last_completed_ms
         ELSE COALESCE(last_exec_updated_ms, floor(extract(epoch from updated_at) * 1000)::bigint)
       END DESC,
       updated_at DESC,
       channel_instance_id DESC
     LIMIT 1`,
    values: [input.channelId],
    maxRows: 1,
  }))[0];
  if (live?.instance_id) {
    return { mode: "live", targetInstanceId: String(live.instance_id) };
  }

  // Priority 4 (Human sender, no live Instance): pick at most one resting Instance.
  const resting = (await transaction.query<CandidateRow>({
    name: "message_work_target_resting_candidate_v1",
    text: `SELECT i.instance_id
      FROM data.instances i
      JOIN data.runs r ON r.run_id = i.run_id AND r.channel_id = i.channel_id
     WHERE i.channel_id = $1
       AND (${RESTING_ELIGIBLE_SQL})
     ORDER BY i.updated_at DESC, i.channel_instance_id DESC
     LIMIT 1`,
    values: [input.channelId],
    maxRows: 1,
  }))[0];
  if (resting?.instance_id) {
    return { mode: "resting", targetInstanceId: String(resting.instance_id) };
  }

  return { mode: "none", targetInstanceId: null };
}
