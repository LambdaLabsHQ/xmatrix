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

/** Presence can decide whether a new conversation needs its first Agent.
 * It must never elect a single recipient from a Channel's existing peers.
 * The historical all_live stamp still means work to every receiving socket,
 * including catch-up on resume. */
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

interface MentionNameRow extends QueryResultRow {
  name: string | null;
  handle: string | null;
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

/** Bare summons have their own launch path and a Human-only address is
 * context. Otherwise every eligible peer receives work, including a peer
 * whose process exited to save resources. Reply placement does not narrow it. */
export async function resolveMessageWorkTarget(
  transaction: DatabaseTransaction,
  input: MessageWorkTargetInput,
): Promise<ResolvedMessageWorkTarget> {
  const bareMention = await classifyBareMentions(transaction, input);
  if (bareMention === "agent") return { mode: "bypass" };
  if (bareMention === "human") return { mode: "none", targetInstanceId: null };

  const peers = await transaction.query<CandidateRow>({
    name: "message_work_target_peer_v1",
    text: `SELECT i.instance_id FROM data.instances i
      JOIN data.runs r ON r.run_id=i.run_id AND r.channel_id=i.channel_id
      WHERE i.channel_id=$1 AND ($2::text IS NULL OR i.instance_id<>$2)
        AND ( (${LIVE_ELIGIBLE_SQL}) OR (${RESTING_ELIGIBLE_SQL}) )
      LIMIT 1`,
    values: [input.channelId, input.senderKind === "agent" ? input.senderInstanceId ?? null : null],
    maxRows: 1,
  });
  return { mode: peers.length ? "all_live" : "none", targetInstanceId: null };
}
