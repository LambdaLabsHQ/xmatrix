/**
 * One user's operator detail, read from every physical shard and merged.
 *
 * Each query names its columns: metadata only. Message and page bodies,
 * `metadata_json`, `configuration_json`, connector secret refs and error
 * text, and Machine host names are never selected, so they cannot leak
 * through a later change to the response shape.
 */

import {
  ADMIN_USER_DETAIL_ACTIVITY_DAYS,
  ADMIN_USER_DETAIL_MAX_ROWS,
  type AdminUserAgentRegistration,
  type AdminUserConnector,
  type AdminUserDetail,
  type AdminUserMachine,
  type AdminUserSpaceMembership,
} from "@xmatrix/protocol";
import type { AuthorityDatabase } from "@xmatrix/db";
import type { QueryResultRow } from "pg";

import { adminActivityGroups, adminDate } from "./postgres-admin-activity-rollup";
import { adminActivityUtcWindow, adminDayAfter } from "./admin-overview-merge";
import {
  adminCount as count,
  adminIso as iso,
  adminListBound,
  adminOptionalIso as optionalIso,
  adminReadTransaction,
  type AdminCountValue as Count,
  type AdminTimeValue as Time,
} from "./postgres-admin-values";
import {
  createPostgresAuthorityFleet,
  type PostgresAuthorityFleet,
} from "./postgres-authority-fleet";
import type { Env } from "./types";


interface MembershipRow extends QueryResultRow {
  space_id: string; name: string; role: string; owner_user_id: string; joined_at: Time;
  members: Count; messages: Count;
  plan: string | null; billing_status: string | null; seat_quantity: number | null;
  current_period_end: Time | null; cancel_at_period_end: boolean | null; grace_until: Time | null;
}

interface AgentRow extends QueryResultRow {
  space_id: string; machine_id: string; harness: string; display_name: string;
  created_at: Time; updated_at: Time;
}

interface MachineRow extends QueryResultRow {
  machine_id: string; status: string; created_at: Time; updated_at: Time;
}

interface ConnectorRow extends QueryResultRow {
  space_id: string; provider_id: string; provider_name: string; status: string;
  created_at: Time; last_checked_at: Time | null;
  requests: Count; requests_last_30d: Count;
  queued: Count; completed: Count; failed: Count; blocked: Count; planned: Count;
  last_request_at: Time | null;
  event_deliveries: Count; event_deliveries_last_30d: Count; last_event_at: Time | null;
  subscribed_channels: Count; subscriptions: Count;
}

interface RunRow extends QueryResultRow {
  status: string; runs: Count; last_30d: Count; last_run_at: Time | null;
}

interface MessageRow extends QueryResultRow {
  total: Count; last_7d: Count; last_30d: Count; last_message_at: Time | null;
  activity: Array<{ day: string; messages: Count }>;
}

interface SettledRow extends QueryResultRow { settled_through: Date | string | null }

/**
 * One person's messages in their Spaces: their own messages counted, their
 * Agents' advancing when they were last active. `$5` starts the unsettled
 * days as read before; the snapshot's own boundary wins if a roll-up landed.
 */
const POSTGRES_ADMIN_USER_MESSAGES_QUERY = `WITH rollup_state AS (
    SELECT settled_through FROM data.admin_activity_rollup WHERE singleton AND settled_through IS NOT NULL
  ), user_facts AS (
    SELECT day, author_kind, messages, last_sent_at FROM data.admin_activity_days
      WHERE space_id = ANY($1::text[]) AND user_id = $2 AND day <= (SELECT settled_through FROM rollup_state)
    UNION ALL
    SELECT day, author_kind, messages, last_sent_at FROM (${adminActivityGroups(
      "message.space_id = ANY($1::text[]) AND message.sent_at >= $5::timestamptz AND (NOT EXISTS (SELECT 1 FROM rollup_state)"
      + " OR message.sent_at >= ((SELECT settled_through FROM rollup_state) + 1)::timestamp AT TIME ZONE 'UTC')")}) live
      WHERE user_id = $2
  ), daily AS (
    SELECT to_char(day, 'YYYY-MM-DD') AS day, SUM(messages) AS messages FROM user_facts
      WHERE author_kind = 'user' AND day >= $6::date GROUP BY day ORDER BY day
  )
  SELECT COALESCE(SUM(messages) FILTER (WHERE author_kind = 'user'), 0) AS total,
    COALESCE(SUM(messages) FILTER (WHERE author_kind = 'user' AND day >= $3::date), 0) AS last_7d,
    COALESCE(SUM(messages) FILTER (WHERE author_kind = 'user' AND day >= $4::date), 0) AS last_30d,
    MAX(last_sent_at) AS last_message_at,
    COALESCE((SELECT json_agg(daily ORDER BY day) FROM daily), '[]'::json) AS activity
  FROM user_facts`;

const ACTIVE_RUN_STATUSES = new Set(["starting", "running"]);

/** The shard-local part of one user's detail, before identity is joined in. */
export type AdminUserShardDetail = Omit<AdminUserDetail, "generatedAt" | "user" | "sessions">;

async function readShard(
  database: AuthorityDatabase,
  shardId: string,
  userId: string,
  now: Date,
  includeMachines: boolean,
): Promise<AdminUserShardDetail> {
  const since30d = new Date(now.getTime() - 30 * 86_400_000);
  const window = adminActivityUtcWindow(now.getTime(), ADMIN_USER_DETAIL_ACTIVITY_DAYS);
  const window7d = adminActivityUtcWindow(now.getTime(), 7);
  const window30d = adminActivityUtcWindow(now.getTime(), 30);
  const bound = ADMIN_USER_DETAIL_MAX_ROWS;
  return adminReadTransaction(database, `admin-user-detail:${shardId}`, "admin.user.detail.read", async (transaction) => {
    const memberships = await transaction.query<MembershipRow>({
      name: "postgres_admin_user_spaces_v2",
      text: `SELECT m.space_id, s.name, m.role, s.owner_user_id, m.created_at AS joined_at,
          (SELECT COUNT(*) FROM data.space_members all_members
            WHERE all_members.space_id = m.space_id) AS members,
          (SELECT COUNT(*) FROM data.messages msg WHERE msg.space_id = m.space_id
            AND msg.container_kind = 'channel'
            AND msg.author_kind = 'user' AND msg.author_id = m.user_id
            AND msg.deleted_at IS NULL) AS messages,
          b.plan, b.status AS billing_status, b.seat_quantity, b.current_period_end,
          b.cancel_at_period_end, b.grace_until
        FROM data.space_members m JOIN data.spaces s USING (space_id)
        LEFT JOIN data.space_billing_subscriptions b ON b.space_id = m.space_id
        WHERE m.user_id = $1 ORDER BY m.created_at DESC, m.space_id LIMIT $2`,
      values: [userId, bound + 1],
      maxRows: bound + 1,
    });
    const spaceIds = memberships.map((row) => row.space_id);

    const agents = await transaction.query<AgentRow>({
      name: "postgres_admin_user_agents_v1",
      text: `SELECT space_id, machine_id, harness, display_name, created_at, updated_at
        FROM data.space_agent_registrations WHERE owner_user_id = $1
        ORDER BY updated_at DESC, space_id, machine_id, harness LIMIT $2`,
      values: [userId, bound + 1],
      maxRows: bound + 1,
    });

    const machines = includeMachines ? await transaction.query<MachineRow>({
      name: "postgres_admin_user_machines_v1",
      text: `SELECT machine_id, status, created_at, updated_at
        FROM data.machine_daemons WHERE owner_user_id = $1
        ORDER BY updated_at DESC, machine_id LIMIT $2`,
      values: [userId, bound + 1],
      maxRows: bound + 1,
    }) : [];

    const connectors = await transaction.query<ConnectorRow>({
      name: "postgres_admin_user_connectors_v3",
      text: `WITH connections AS MATERIALIZED (
          SELECT connection_id, space_id, provider_id, provider_name, status, created_at, last_checked_at
          FROM data.app_connector_connections WHERE created_by = $1
          ORDER BY created_at DESC, connection_id LIMIT $2
        )
        SELECT c.space_id, c.provider_id, c.provider_name, c.status, c.created_at, c.last_checked_at,
          executions.*, events.*,
          (SELECT COUNT(DISTINCT relation.channel_id) FROM data.app_source_relations relation
            WHERE relation.connection_id = c.connection_id AND relation.space_id = c.space_id) AS subscribed_channels,
          (SELECT COUNT(*) FROM data.app_source_relations relation
            WHERE relation.connection_id = c.connection_id AND relation.space_id = c.space_id) AS subscriptions
        FROM connections c
        CROSS JOIN LATERAL (
          SELECT COUNT(*) AS requests, COUNT(*) FILTER (WHERE created_at >= $3) AS requests_last_30d,
            COUNT(*) FILTER (WHERE status = 'queued') AS queued,
            COUNT(*) FILTER (WHERE status = 'completed') AS completed,
            COUNT(*) FILTER (WHERE status = 'failed') AS failed,
            COUNT(*) FILTER (WHERE status = 'blocked') AS blocked,
            COUNT(*) FILTER (WHERE status = 'planned') AS planned,
            MAX(created_at) AS last_request_at
          FROM data.app_connector_executions execution
          WHERE execution.space_id = c.space_id AND execution.provider_id = c.provider_id
            AND execution.connection_id = c.connection_id
        ) executions
        CROSS JOIN LATERAL (
          SELECT COUNT(*) AS event_deliveries,
            COUNT(*) FILTER (WHERE created_at >= $3) AS event_deliveries_last_30d,
            MAX(created_at) AS last_event_at
          FROM data.messages message
          WHERE message.space_id = c.space_id AND message.container_kind = 'channel'
            AND message.author_kind = 'app'
            AND message.author_id = c.provider_id AND message.deleted_at IS NULL
            AND starts_with(message.message_id, 'app:' || c.provider_id || ':')
        ) events
        ORDER BY c.created_at DESC, c.connection_id`,
      values: [userId, bound + 1, since30d],
      maxRows: bound + 1,
    });

    const runs = await transaction.query<RunRow>({
      name: "postgres_admin_user_runs_v1",
      text: `SELECT status, COUNT(*) AS runs,
          COUNT(*) FILTER (WHERE created_at >= $2) AS last_30d,
          MAX(created_at) AS last_run_at
        FROM data.runs WHERE owner_user_id = $1 GROUP BY status ORDER BY status LIMIT 100`,
      values: [userId, since30d],
      maxRows: 100,
    });

    // Settled days come from the rollup; only the days after them are read
    // from messages, from the boundary read first so that scan is planned on it.
    const settled = spaceIds.length ? (await transaction.query<SettledRow>({
      name: "postgres_admin_user_settled_v1",
      text: "SELECT settled_through FROM data.admin_activity_rollup WHERE singleton",
      values: [],
      maxRows: 1,
    }))[0] : undefined;
    const settledThrough = settled?.settled_through ? adminDate(settled.settled_through) : null;
    const messages = spaceIds.length ? (await transaction.query<MessageRow>({
      name: "postgres_admin_user_messages_v3",
      text: POSTGRES_ADMIN_USER_MESSAGES_QUERY,
      values: [spaceIds, userId, window7d.firstDay, window30d.firstDay,
        settledThrough === null ? "-infinity" : `${adminDayAfter(settledThrough)}T00:00:00.000Z`, window.firstDay],
      maxRows: 1,
    }))[0] : undefined;
    const activity = messages?.activity ?? [];

    const pages = (await transaction.query<{ pages: Count } & QueryResultRow>({
      name: "postgres_admin_user_pages_v1",
      text: "SELECT COUNT(*) AS pages FROM data.pages WHERE created_by_user_id = $1",
      values: [userId],
      maxRows: 1,
    }))[0];

    const { truncated, cut } = adminListBound(bound);
    const byStatus: Record<string, number> = {};
    let lastRunAt: string | undefined;
    for (const row of runs) {
      byStatus[row.status] = count(row.runs);
      const at = optionalIso(row.last_run_at);
      if (at && (!lastRunAt || at > lastRunAt)) lastRunAt = at;
    }
    const total = Object.values(byStatus).reduce((sum, value) => sum + value, 0);
    return {
      spaces: cut(memberships, "spaces").map((row): AdminUserSpaceMembership => ({
        spaceId: row.space_id,
        name: row.name,
        role: row.role,
        ownerUserId: row.owner_user_id,
        joinedAt: iso(row.joined_at),
        members: count(row.members),
        messages: count(row.messages),
        ...(row.plan && row.billing_status ? {
          billing: {
            plan: row.plan,
            status: row.billing_status,
            seats: row.seat_quantity ?? 0,
            ...(optionalIso(row.current_period_end) ? { currentPeriodEnd: optionalIso(row.current_period_end) } : {}),
            cancelAtPeriodEnd: row.cancel_at_period_end === true,
            ...(optionalIso(row.grace_until) ? { graceUntil: optionalIso(row.grace_until) } : {}),
          },
        } : {}),
      })),
      agents: cut(agents, "agents").map((row): AdminUserAgentRegistration => ({
        spaceId: row.space_id,
        machineId: row.machine_id,
        harness: row.harness,
        displayName: row.display_name,
        createdAt: iso(row.created_at),
        updatedAt: iso(row.updated_at),
      })),
      machines: cut(machines, "machines").map((row): AdminUserMachine => ({
        machineId: row.machine_id,
        status: row.status,
        createdAt: iso(row.created_at),
        updatedAt: iso(row.updated_at),
      })),
      connectors: cut(connectors, "connectors").map((row): AdminUserConnector => ({
        spaceId: row.space_id,
        providerId: row.provider_id,
        providerName: row.provider_name,
        usage: {
          requests: count(row.requests),
          requestsLast30d: count(row.requests_last_30d),
          byStatus: {
            queued: count(row.queued), completed: count(row.completed), failed: count(row.failed),
            blocked: count(row.blocked), planned: count(row.planned),
          },
          ...(optionalIso(row.last_request_at) ? { lastRequestAt: optionalIso(row.last_request_at) } : {}),
          eventDeliveries: count(row.event_deliveries),
          eventDeliveriesLast30d: count(row.event_deliveries_last_30d),
          ...(optionalIso(row.last_event_at) ? { lastEventAt: optionalIso(row.last_event_at) } : {}),
          subscribedChannels: count(row.subscribed_channels),
          subscriptions: count(row.subscriptions),
        },
        status: row.status,
        createdAt: iso(row.created_at),
        ...(optionalIso(row.last_checked_at) ? { lastCheckedAt: optionalIso(row.last_checked_at) } : {}),
      })),
      runs: {
        total,
        active: Object.entries(byStatus)
          .filter(([status]) => ACTIVE_RUN_STATUSES.has(status))
          .reduce((sum, [, value]) => sum + value, 0),
        last30d: runs.reduce((sum, row) => sum + count(row.last_30d), 0),
        byStatus,
        ...(lastRunAt ? { lastRunAt } : {}),
      },
      messages: {
        total: count(messages?.total),
        last7d: count(messages?.last_7d),
        last30d: count(messages?.last_30d),
        ...(optionalIso(messages?.last_message_at) ? { lastMessageAt: optionalIso(messages?.last_message_at) } : {}),
      },
      pagesCreated: count(pages?.pages),
      activity: activity.map((row) => ({ date: row.day, messages: count(row.messages) })),
      truncated,
    };
  });
}

function laterOf(left?: string, right?: string): string | undefined {
  if (!left) return right;
  if (!right) return left;
  return left > right ? left : right;
}

/** Merge shard parts and fill the activity series with zero days, oldest first. */
export function mergeAdminUserShardDetails(
  parts: readonly AdminUserShardDetail[],
  nowMs: number,
): AdminUserShardDetail {
  const window = adminActivityUtcWindow(nowMs, ADMIN_USER_DETAIL_ACTIVITY_DAYS);
  const daily = new Map<string, number>();
  for (let day = new Date(window.since).getTime(); day < new Date(window.before).getTime(); day += 86_400_000) {
    daily.set(new Date(day).toISOString().slice(0, 10), 0);
  }
  const byStatus: Record<string, number> = {};
  const merged: AdminUserShardDetail = {
    spaces: [], agents: [], machines: [], connectors: [],
    runs: { total: 0, active: 0, last30d: 0, byStatus },
    messages: { total: 0, last7d: 0, last30d: 0 },
    pagesCreated: 0,
    activity: [],
    truncated: [],
  };
  for (const part of parts) {
    merged.spaces.push(...part.spaces);
    merged.agents.push(...part.agents);
    merged.machines.push(...part.machines);
    merged.connectors.push(...part.connectors);
    merged.runs.total += part.runs.total;
    merged.runs.active += part.runs.active;
    merged.runs.last30d += part.runs.last30d;
    for (const [status, value] of Object.entries(part.runs.byStatus)) {
      byStatus[status] = (byStatus[status] ?? 0) + Number(value);
    }
    const lastRunAt = laterOf(merged.runs.lastRunAt, part.runs.lastRunAt);
    if (lastRunAt) merged.runs.lastRunAt = lastRunAt;
    merged.messages.total += part.messages.total;
    merged.messages.last7d += part.messages.last7d;
    merged.messages.last30d += part.messages.last30d;
    const lastMessageAt = laterOf(merged.messages.lastMessageAt, part.messages.lastMessageAt);
    if (lastMessageAt) merged.messages.lastMessageAt = lastMessageAt;
    merged.pagesCreated += part.pagesCreated;
    for (const point of part.activity) {
      if (daily.has(point.date)) daily.set(point.date, daily.get(point.date)! + point.messages);
    }
    for (const key of part.truncated) if (!merged.truncated.includes(key)) merged.truncated.push(key);
  }
  merged.activity = [...daily].map(([date, messages]) => ({ date, messages }));
  return merged;
}

export async function readPostgresAdminUserDetailFromFleet(
  fleet: Pick<PostgresAuthorityFleet, "defaultShardId" | "physicalShards">,
  userId: string,
  now: string,
): Promise<AdminUserShardDetail> {
  const nowDate = new Date(now);
  if (!Number.isFinite(nowDate.getTime())) throw new Error("admin user detail now is invalid");
  const parts = await Promise.all(fleet.physicalShards.map(({ shardId, database }) =>
    readShard(database, shardId, userId, nowDate, shardId === fleet.defaultShardId)));
  return mergeAdminUserShardDetails(parts, nowDate.getTime());
}

export function readPostgresAdminUserDetail(
  env: Env,
  userId: string,
  now: string,
): Promise<AdminUserShardDetail> {
  const fleet = createPostgresAuthorityFleet(env, {
    applicationName: "xmatrix-hub-admin-user-detail",
    statementTimeoutMs: 8_000,
    transactionTimeoutMs: 20_000,
    lockTimeoutMs: 2_000,
  });
  return readPostgresAdminUserDetailFromFleet(fleet, userId, now);
}
