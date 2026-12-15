import type { QueryResultRow } from "pg";
import {
  TERMINAL_RUN_STATUS_SQL,
  canonicalMentionToken,
  filterOperationalMentions,
  isMentionAddressStart,
  mentionAddressTokens,
  scanMentionAddresses,
  utf8ByteLength,
} from "@xmatrix/protocol";
import type { DatabaseTransaction } from "./contracts.js";
import { channelCapabilityPredicate } from "./channel-capability-policy.js";

/**
 * Authoritative work target decided at message append time for a normal Human
 * or Agent message with no explicit Agent `@` address and no broadcast (`@all`).
 *
 * - `bypass`: the message operationally mentions a Channel/Space Agent by its
 *   bare name (e.g. `@claude`), so existing mention/launch behavior stays intact.
 * - `all_live`: deliver `work` to every live Agent Instance in the Channel
 *   (excluding the sending Instance itself, used equally for unmentioned Human
 *   and Agent messages whenever at least one other live Instance exists),
 *   without waking resting instances.
 * - `live`: deliver `work` only to `targetInstanceId`; peers receive `context`.
 * - `resting`: no live target was chosen (or a reply targets a resting Agent);
 *   wake only `targetInstanceId` and keep live peers as `context`.
 * - `none`: wake no Agent at all (`@person`-only, solo Agent with no other live
 *   peer, or no eligible candidates).
 */
export type ResolvedMessageWorkTarget =
  | { mode: "bypass" }
  | { mode: "all_live"; targetInstanceId: null }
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

const MAX_BARE_MENTION_CANDIDATE_TOKENS = 16;
const BARE_TOKEN_SEGMENT = /^([^\s*\p{Ps}\p{Pe}\p{Pi}\p{Pf}"'、，。；：！？.,!?;:]{1,80})/u;
const ASCII_PREFIX_TOKEN = /^([a-z0-9][a-z0-9_-]{0,79})/iu;
const SECOND_WORD_SEGMENT = /^ ([^\s*\p{Ps}\p{Pe}\p{Pi}\p{Pf}"'、，。；：！？.,!?;:]{1,40})/u;

const LIVE_ELIGIBLE_SQL = `i.status IN ('online','idle','busy')
  AND NULLIF(i.presentation_json->>'offlineReason', '') IS NULL
  AND r.status IN ('starting','running')
  AND r.metadata_json->'stopRequest' IS NULL
  AND r.metadata_json->'executionCancellation' IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM data.registration_stop_intents s
    WHERE s.run_id = r.run_id AND s.state = 'pending'
  )`;

// Match `registration_wake_resting_candidates_v6`: a pending stop intent on an
// already-terminal Run is old-run cleanup, not a block on waking the Instance
// into a fresh successor Run (which re-checks current registration grants).
const RESTING_ELIGIBLE_SQL = `i.status = 'offline'
  AND i.rest_state IN ('sleeping','interrupted')
  AND r.status IN (${TERMINAL_RUN_STATUS_SQL})
  AND NOT EXISTS (
    SELECT 1 FROM data.agent_reborn_intents intent
    WHERE intent.source_instance_id = i.instance_id AND intent.state IN ('waiting','prepared')
  )`;

/**
 * Ranks live-eligible Instances in one Channel using a single `LEFT JOIN LATERAL`
 * keyed by `e.run_id = i.run_id` so PostgreSQL uses the existing
 * `UNIQUE (run_id, execution_id, source_message_id)` index on
 * `data.agent_message_executions` without scanning unrelated Channel history.
 */
const LIVE_WORK_TARGET_CANDIDATE_SQL = `WITH live_candidates AS (
  SELECT i.instance_id,
    i.updated_at,
    i.channel_instance_id,
    (i.status IN ('online','idle')
      AND NOT COALESCE(exec_stats.has_active_exec, FALSE)) AS is_idle,
    exec_stats.last_completed_ms,
    exec_stats.last_exec_updated_ms
  FROM data.instances i
  JOIN data.runs r ON r.run_id = i.run_id AND r.channel_id = i.channel_id
  LEFT JOIN LATERAL (
    SELECT
      BOOL_OR(e.state IN ('accepted','running')) AS has_active_exec,
      MAX(e.finished_at_millis) FILTER (WHERE e.state = 'completed') AS last_completed_ms,
      MAX(e.updated_at_millis) AS last_exec_updated_ms
    FROM data.agent_message_executions e
    WHERE e.run_id = i.run_id
  ) exec_stats ON TRUE
 WHERE i.channel_id = $1
   AND ($2::text IS NULL OR i.instance_id <> $2)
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
 LIMIT 1`;

interface MentionNameRow extends QueryResultRow {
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
 * Pure scanner that extracts at most {@link MAX_BARE_MENTION_CANDIDATE_TOKENS}
 * canonical bare `@name` candidate tokens from operational (non-quoted,
 * non-code) positions in `body`. Used to push `= ANY($n::text[])` filters into
 * PostgreSQL instead of scanning the Space's entire member directory.
 */
function extractBareMentionCandidateTokens(
  body: string,
  maxTokens = MAX_BARE_MENTION_CANDIDATE_TOKENS,
): string[] {
  if (!body || !/[@＠]/u.test(body) || utf8ByteLength(body) > 64 * 1024) return [];
  const rawSpans: Array<{ start: number; end: number; first: string; second?: string }> = [];
  for (let index = 0; index < body.length; index += 1) {
    if (!isMentionAddressStart(body, index)) continue;
    const afterAt = body.slice(index + 1);
    const firstMatch = BARE_TOKEN_SEGMENT.exec(afterAt);
    if (!firstMatch) continue;
    const first = firstMatch[1]!;
    const afterFirst = afterAt.slice(first.length);
    // Skip exact `@name:1` instance mentions (handled before default target selection).
    if (/^[:：]\d/u.test(afterFirst)) continue;
    const secondMatch = SECOND_WORD_SEGMENT.exec(afterFirst);
    rawSpans.push({
      start: index,
      end: index + 1 + first.length,
      first,
      ...(secondMatch ? { second: `${first} ${secondMatch[1]!}` } : {}),
    });
  }
  if (rawSpans.length === 0) return [];
  const operational = filterOperationalMentions(body, rawSpans);
  const tokens: string[] = [];
  const seen = new Set<string>();
  const add = (raw: string): boolean => {
    const token = canonicalMentionToken(raw);
    if (!token || seen.has(token)) return tokens.length < maxTokens;
    seen.add(token);
    tokens.push(token);
    return tokens.length < maxTokens;
  };
  for (const span of operational) {
    if (!add(span.first)) break;
    const asciiPrefix = ASCII_PREFIX_TOKEN.exec(span.first)?.[1];
    if (asciiPrefix && asciiPrefix.length < span.first.length && !add(asciiPrefix)) break;
    if (span.second && !add(span.second)) break;
  }
  return tokens;
}

function hasOperationalBareMatch(body: string, rows: readonly MentionNameRow[]): boolean {
  const names: string[] = [];
  for (const row of rows) {
    if (row.name) names.push(row.name);
    if (row.handle) names.push(row.handle);
  }
  const tokens = mentionAddressTokens(names);
  if (tokens.length === 0) return false;
  for (const match of filterOperationalMentions(body, scanMentionAddresses(body, tokens))) {
    if (/^[:：]\d/u.test(body.slice(match.start + 1 + match.token.length))) continue;
    return true;
  }
  return false;
}

/**
 * Classifies bare `@name` operational mentions in `body` using two independent
 * `= ANY(...)` queries (Agents first, Humans second) so large Space membership
 * can never truncate or crowd out Agent registrations.
 */
async function classifyBareMentions(
  transaction: DatabaseTransaction,
  input: Pick<MessageWorkTargetInput, "spaceId" | "channelId" | "body">,
): Promise<"agent" | "human" | "none"> {
  const candidates = extractBareMentionCandidateTokens(input.body);
  if (candidates.length === 0) return "none";

  const agentRows = await transaction.query<MentionNameRow>({
    name: "message_work_target_agent_mentions_v2",
    text: `SELECT COALESCE(NULLIF(registration.display_name,''), registration.harness) AS name,
        registration.harness AS handle
      FROM data.space_agent_registrations registration
     WHERE registration.space_id = $1
       AND (
         lower(btrim(registration.display_name)) = ANY($2::text[])
         OR lower(btrim(registration.harness)) = ANY($2::text[])
       )
     LIMIT 64`,
    values: [input.spaceId, candidates],
    maxRows: 64,
  });
  if (hasOperationalBareMatch(input.body, agentRows)) return "agent";

  const humanRows = await transaction.query<MentionNameRow>({
    name: "message_work_target_human_mentions_v2",
    text: `SELECT COALESCE(NULLIF(h.name,''), m.display_name, '') AS name,
        h.handle
      FROM data.channels c
      JOIN data.space_members m ON m.space_id = c.space_id
      LEFT JOIN control.auth_users h ON h.id = m.user_id
     WHERE c.space_id = $1 AND c.channel_id = $2
       AND (
         lower(btrim(COALESCE(NULLIF(h.name,''), m.display_name, ''))) = ANY($3::text[])
         OR lower(btrim(COALESCE(h.handle, ''))) = ANY($3::text[])
       )
       AND ${channelCapabilityPredicate({
         capability: "message_content_read",
         channelAlias: "c",
         principalKindSql: "'user'",
         principalIdSql: "m.user_id",
       })}
     LIMIT 64`,
    values: [input.spaceId, input.channelId, candidates],
    maxRows: 64,
  });
  return hasOperationalBareMatch(input.body, humanRows) ? "human" : "none";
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
      name: "message_work_target_reply_author_v2",
      text: `SELECT m.author_kind,
          COALESCE(NULLIF(m.preview_json->'senderSnapshot'->>'instanceId', ''), m.author_id) AS author_instance_id,
          m.origin_channel_id
        FROM data.messages m
       WHERE m.space_id = $1 AND m.channel_id = $2 AND m.message_id = $3
         AND m.container_kind = 'channel'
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
        return { mode: "all_live", targetInstanceId: null };
      }
      if (target?.is_resting_eligible === true) {
        return { mode: "resting", targetInstanceId: String(target.instance_id) };
      }
    }
  }

  // Priority 2 (Human and Agent senders equally): if any live peer Instance
  // exists in this Channel (excluding self for Agent senders), wake every live
  // peer (`all_live`) rather than gating by sender kind.
  const excludedInstanceId = input.senderKind === "agent"
    ? (typeof input.senderInstanceId === "string" && input.senderInstanceId.trim()
      ? input.senderInstanceId.trim()
      : null)
    : null;
  const live = (await transaction.query<CandidateRow>({
    name: "message_work_target_live_candidate_v3",
    text: LIVE_WORK_TARGET_CANDIDATE_SQL,
    values: [input.channelId, excludedInstanceId],
    maxRows: 1,
  }))[0];
  if (live?.instance_id) {
    return { mode: "all_live", targetInstanceId: null };
  }

  // Solo Agent posts with no live peer do not wake sleeping/resting Instances
  // unless Priority 1 explicitly replied to a resting peer.
  if (input.senderKind === "agent") {
    return { mode: "none", targetInstanceId: null };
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
