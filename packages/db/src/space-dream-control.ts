import type { QueryResultRow } from "pg";
import type {
  SpaceDreamMetrics,
  SpaceDreamProposalResolution,
  SpaceDreamRecord,
  SpaceDreamReport,
} from "@xmatrix/protocol";
import { runControlCommand } from "./control-command.js";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { compact, nullIso, optStr } from "./row-codec.js";
import { execQuery, queryOne, queryRows } from "./space-members.js";
import { storedIso } from "./stored-values.js";

export const SPACE_DREAM_OPEN_SCOPE = "open";
export const MAX_SPACE_DREAM_PAGES = 250;

const DREAM_COLUMNS = `space_id, dream_id, scope, state, trigger_kind, requested_by_user_id,
  tree_hash, page_count, metrics_json, report_json, proposal_states_json, error_text,
  started_at, completed_at, updated_at`;

const METRIC_KEYS = [
  "pageCount", "totalChars", "bloatedPages", "emptyOrphanPages", "untitledPages",
  "missingSummaryPages", "duplicateTitleClusters", "stalePages", "spentOneShotPrograms",
] as const satisfies readonly (keyof SpaceDreamMetrics)[];

export interface SpaceDreamSnapshotPage {
  readonly pageId: string;
  readonly parentPageId: string | null;
  readonly title: string;
  readonly accessMode: "open";
  readonly headRevision: number;
  readonly updatedAt: string;
  readonly summary: string | null;
  readonly summaryRevision: number | null;
  readonly charLength: number;
  readonly bodyPreview: string;
  readonly hasChildren: boolean;
  readonly governance: boolean;
  readonly agentSuggestOnly: boolean;
  readonly canEdit: boolean;
  /**
   * Names of top-level `norn run` fences still on this Page whose latest program
   * row is terminal (`completed` or `failed`). Safe candidates for Dream cleanup.
   */
  readonly spentOneShotPrograms: readonly string[];
}

export interface DueSpaceDreamCandidate {
  readonly spaceId: string;
  readonly readerUserId: string;
}

function normalizeMetrics(raw: unknown): SpaceDreamMetrics {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : null;
  return Object.fromEntries(METRIC_KEYS.map((key) => {
    const v = obj ? Number(obj[key]) : 0;
    return [key, Number.isFinite(v) && v >= 0 ? Math.trunc(v) : 0];
  })) as unknown as SpaceDreamMetrics;
}

function normalizeProposalStates(raw: unknown): Record<string, SpaceDreamProposalResolution> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: Record<string, SpaceDreamProposalResolution> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const item = value as Record<string, unknown>;
    if (item.status !== "applied" && item.status !== "delegated" && item.status !== "dismissed") continue;
    if (typeof item.at !== "string" || typeof item.byUserId !== "string") continue;
    result[key] = compact({
      status: item.status as SpaceDreamProposalResolution["status"],
      at: item.at,
      byUserId: item.byUserId,
      conversationId: typeof item.conversationId === "string" ? item.conversationId : undefined,
      note: typeof item.note === "string" ? item.note : undefined,
    });
  }
  return result;
}

function mapDreamRow(row: QueryResultRow): SpaceDreamRecord {
  return {
    dreamId: String(row.dream_id),
    scope: String(row.scope),
    state: row.state as SpaceDreamRecord["state"],
    triggerKind: row.trigger_kind as SpaceDreamRecord["triggerKind"],
    treeHash: String(row.tree_hash),
    pageCount: Number(row.page_count) || 0,
    metrics: normalizeMetrics(row.metrics_json),
    report: row.report_json && typeof row.report_json === "object"
      ? (row.report_json as SpaceDreamReport)
      : null,
    proposalStates: normalizeProposalStates(row.proposal_states_json),
    errorText: optStr(row.error_text) ?? null,
    startedAt: storedIso(row.started_at),
    completedAt: nullIso(row.completed_at),
    updatedAt: storedIso(row.updated_at),
  };
}

export async function readLatestSpaceDreamInTx(
  tx: DatabaseTransaction,
  input: { readonly spaceId: string; readonly scope: string; readonly retryWindowMs: number },
): Promise<{
  readonly latest: SpaceDreamRecord | null;
  readonly earlierDone: SpaceDreamRecord | null;
  readonly recentFailures: number;
}> {
  const latest = await queryOne(tx, "space_dream_latest_v1", `SELECT ${DREAM_COLUMNS} FROM data.space_dreams
      WHERE space_id=$1 AND scope=$2 ORDER BY started_at DESC LIMIT 1`, [input.spaceId, input.scope]);
  const earlierDone = latest?.state === "done"
    ? undefined
    : await queryOne(tx, "space_dream_latest_done_v1", `SELECT ${DREAM_COLUMNS} FROM data.space_dreams
        WHERE space_id=$1 AND scope=$2 AND state='done' ORDER BY started_at DESC LIMIT 1`, [input.spaceId, input.scope]);
  const failRow = await queryOne<QueryResultRow & { failed_count: string }>(tx, "space_dream_recent_failures_v1",
    `SELECT count(*)::text AS failed_count FROM data.space_dreams
      WHERE space_id=$1 AND scope=$2 AND state='failed'
        AND started_at >= clock_timestamp() - make_interval(secs => $3::double precision / 1000.0)`,
    [input.spaceId, input.scope, Math.max(60_000, Math.trunc(input.retryWindowMs))]);
  return {
    latest: latest ? mapDreamRow(latest) : null,
    earlierDone: earlierDone ? mapDreamRow(earlierDone) : null,
    recentFailures: Number(failRow?.failed_count ?? 0) || 0,
  };
}

export async function readSpaceDreamByIdInTx(
  tx: DatabaseTransaction,
  input: { readonly spaceId: string; readonly dreamId: string },
): Promise<SpaceDreamRecord | null> {
  const row = await queryOne(tx, "space_dream_by_id_v1",
    `SELECT ${DREAM_COLUMNS} FROM data.space_dreams WHERE space_id=$1 AND dream_id=$2 LIMIT 1`,
    [input.spaceId, input.dreamId]);
  return row ? mapDreamRow(row) : null;
}

export async function startSpaceDreamInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly dreamId: string;
    readonly scope: string;
    readonly triggerKind: "scheduled" | "manual";
    readonly requestedByUserId: string;
    readonly treeHash: string;
    readonly pageCount: number;
    readonly metrics: SpaceDreamMetrics;
    readonly staleAfterMs: number;
  },
): Promise<{ readonly started: boolean; readonly dream: SpaceDreamRecord | null }> {
  // Expire abandoned running dreams older than staleAfterMs so a crashed daemon never blocks future runs.
  await execQuery(tx, "space_dream_expire_stale_v1", `UPDATE data.space_dreams
      SET state='failed', error_text='dream_timed_out', updated_at=clock_timestamp()
      WHERE space_id=$1 AND scope=$2 AND state='running'
        AND started_at < clock_timestamp() - make_interval(secs => $3::double precision / 1000.0)`,
    [input.spaceId, input.scope, Math.max(60_000, Math.trunc(input.staleAfterMs))]);
  const inFlight = await queryOne(tx, "space_dream_active_v1", `SELECT ${DREAM_COLUMNS} FROM data.space_dreams
      WHERE space_id=$1 AND scope=$2 AND state='running' ORDER BY started_at DESC LIMIT 1`, [input.spaceId, input.scope]);
  if (inFlight) return { started: false, dream: mapDreamRow(inFlight) };
  const inserted = await queryOne(tx, "space_dream_insert_v1", `INSERT INTO data.space_dreams (
        space_id, dream_id, scope, state, trigger_kind, requested_by_user_id, tree_hash, page_count, metrics_json
      ) VALUES ($1,$2,$3,'running',$4,$5,$6,$7,$8::jsonb) RETURNING ${DREAM_COLUMNS}`,
    [input.spaceId, input.dreamId, input.scope, input.triggerKind,
      input.requestedByUserId, input.treeHash, input.pageCount, JSON.stringify(input.metrics)]);
  return { started: Boolean(inserted), dream: inserted ? mapDreamRow(inserted) : null };
}

export async function recordSpaceDreamInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly dreamId: string;
    readonly report: SpaceDreamReport | null;
    readonly errorText?: string | null;
  },
): Promise<{ readonly recorded: boolean }> {
  const done = input.report !== null;
  const updated = await queryOne(tx, "space_dream_record_v1", `UPDATE data.space_dreams
      SET state=$3, report_json=$4::jsonb, error_text=$5,
          completed_at=CASE WHEN $3='done' THEN clock_timestamp() ELSE NULL END,
          updated_at=clock_timestamp()
      WHERE space_id=$1 AND dream_id=$2 AND state='running' RETURNING dream_id`,
    [input.spaceId, input.dreamId, done ? "done" : "failed",
      done ? JSON.stringify(input.report) : null,
      done ? null : (input.errorText?.slice(0, 500) ?? "dream_answer_invalid")]);
  return { recorded: Boolean(updated) };
}

export async function setSpaceDreamProposalStateInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly dreamId: string;
    readonly proposalId: string;
    readonly resolution: SpaceDreamProposalResolution;
  },
): Promise<SpaceDreamRecord | null> {
  const row = await queryOne(tx, "space_dream_proposal_state_v1", `UPDATE data.space_dreams
      SET proposal_states_json=jsonb_set(COALESCE(proposal_states_json, '{}'::jsonb), ARRAY[$3::text], $4::jsonb, true),
          updated_at=clock_timestamp()
      WHERE space_id=$1 AND dream_id=$2 AND state='done' RETURNING ${DREAM_COLUMNS}`,
    [input.spaceId, input.dreamId, input.proposalId, JSON.stringify(input.resolution)]);
  return row ? mapDreamRow(row) : null;
}

/**
 * Lists active Spaces on this shard eligible for a periodic Space Dream pass:
 * Spaces with at least one recent Overview reader and open pages updated since
 * their last completed dream (or never dreamed), bounded by `limit`.
 */
export async function dueSpaceDreamCandidates(
  database: AuthorityDatabase,
  input: {
    readonly requestId: string;
    readonly shardId: string;
    readonly limit: number;
    readonly minIntervalMs: number;
  },
): Promise<DueSpaceDreamCandidate[]> {
  const limit = Math.max(1, Math.min(25, Math.trunc(input.limit)));
  const minIntervalSecs = Math.max(60, Math.trunc(input.minIntervalMs / 1000));
  return runControlCommand(database, {
    context: { requestId: input.requestId, operation: "page.dream.due" }, singleRead: true,
  }, async (tx) => (await queryRows<QueryResultRow & { space_id: string; reader_user_id: string }>(tx,
    "space_dream_due_spaces_v1", `SELECT DISTINCT ON (r.space_id) r.space_id, r.user_id AS reader_user_id
        FROM data.page_briefing_readers r
        JOIN control.space_placement p ON p.space_id=r.space_id
        WHERE p.state='active' AND p.target_shard_id IS NULL AND p.shard_id=$1
          AND r.opened_at > now() - interval '14 days'
          AND EXISTS (SELECT 1 FROM data.pages pg WHERE pg.space_id=r.space_id AND pg.access_mode='open')
          AND NOT EXISTS (
            SELECT 1 FROM data.space_dreams d WHERE d.space_id=r.space_id AND d.scope=$2
              AND ((d.state='running' AND d.started_at > now() - interval '30 minutes')
                OR (d.state='done' AND d.started_at > now() - make_interval(secs => $3::double precision)))
          )
        ORDER BY r.space_id, r.opened_at DESC LIMIT $4`,
    [input.shardId, SPACE_DREAM_OPEN_SCOPE, minIntervalSecs, limit], limit))
    .map((row) => ({ spaceId: row.space_id, readerUserId: row.reader_user_id })));
}
