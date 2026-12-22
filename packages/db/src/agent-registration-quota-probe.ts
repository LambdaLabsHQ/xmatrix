import {
  ACCOUNT_QUOTA_SCOPE, parseRoutingQuotaProbeResponse, attributeRoutingQuotaRefusal, clampRoutingQuotaObservedTime, currentRoutingQuotaWindows,
  digestCanonicalCloneCborV1, mergeRoutingQuotaWindows, parseLlmQuotaAccount, quotaAccountBalance, ROUTING_QUOTA_MAX_CLOCK_SKEW_MS,
  routingModelOptionNamed, routingModelOptions, routingQuotaAccountPartExpiry, routingQuotaObservation, routingQuotaProbeObservations,
  routingQuotaVerdict, routingQuotaRecordWithWindows, type RoutingBillingHolds, type RoutingQuotaVerdict, routingQuotaRecord,
  routingQuotaUsageWindows, UNRESOLVED_QUOTA_SCOPE, type AgentRegistrationLiveState, type LlmQuotaAccount,
  type LlmQuotaUsage, type LlmUsage, type RoutingModelOption, type RoutingQuotaProbeRequest, type RoutingQuotaRecord,
  type RoutingQuotaWindow,
} from "@xmatrix/protocol";
import type { QueryResultRow } from "pg";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import type { DatabasePlacementContext } from "./context.js";
import { compact, optIso } from "./row-codec.js";
import { storedObject } from "./stored-values.js";

export const REGISTRATION_QUOTA_PROBE_TARGET_PREFIX = "registration:";
export const REGISTRATION_QUOTA_POOL_SQL =
  `COALESCE(NULLIF(btrim(e.declaration_json->>'quotaPoolId'),''),'registration:'||e.machine_id||':'||e.harness)`;
const OBS_COLS_SQL = `(owner_user_id,quota_pool_id,remaining,observed_at,expires_at,source,windows_json,account_json,scoped_windows_json,scoped_observed_at,scoped_expires_at)`;

export function currentRegistrationQuotaSql(alias: string): string {
  return `${alias}.observed_at<=statement_timestamp() AND (${alias}.expires_at>statement_timestamp()
    OR ${alias}.scoped_expires_at>statement_timestamp()
    OR (${alias}.account_json ? 'billingRefusalScopes'
      AND jsonb_typeof(${alias}.account_json->'billingRefusalScopes')='object'
      AND ${alias}.account_json->'billingRefusalScopes'<>'{}'::jsonb))`;
}

export function currentRegistrationQuotaJoin(alias: string): string {
  return `LEFT JOIN control.registration_quota_observations ${alias} ON ${alias}.owner_user_id=e.owner_user_id
    AND ${alias}.quota_pool_id=${REGISTRATION_QUOTA_POOL_SQL} AND ${currentRegistrationQuotaSql(alias)}`;
}

export function registrationQuotaColumns(alias: string): string {
  return ["source", "remaining", "observed_at", "expires_at", "windows_json", "account_json", "scoped_windows_json",
    "scoped_observed_at", "scoped_expires_at"].map(column => `${alias}.${column}`).join(",");
}

const time = (value: unknown) => value instanceof Date ? value.getTime() : typeof value === "string" ? Date.parse(value) : NaN;

export function isRegistrationBillingRefusalRow(row: Record<string, unknown> | undefined, now = Date.now()): boolean {
  if (!row || row.source !== "daemon") return false;
  const expires = time(row.expires_at);
  return Number.isFinite(expires) && expires > now && storedObject(row.account_json).billingRefusal === true;
}

export function registrationQuotaAccount(row: Record<string, unknown> | undefined): LlmQuotaAccount | undefined {
  return isRegistrationBillingRefusalRow(row) ? { allowed: false } : parseLlmQuotaAccount(row?.account_json);
}

function registrationBillingRefusalScopeEntries(row: Record<string, unknown> | undefined, now = Date.now()):
  Array<{ scope: string; observedAt: number; expiresAt: number }> {
  const scopes = storedObject(storedObject(row?.account_json).billingRefusalScopes);
  const active: Array<{ scope: string; observedAt: number; expiresAt: number }> = [];
  for (const [rawScope, rawEntry] of Object.entries(scopes)) {
    const scope = rawScope.trim(), entry = storedObject(rawEntry);
    const observedAt = time(entry.observedAt), expiresAt = time(entry.expiresAt);
    if (scope && Number.isFinite(observedAt) && observedAt <= now && Number.isFinite(expiresAt) && expiresAt > now) {
      active.push({ scope, observedAt, expiresAt });
    }
  }
  return active;
}

export function modelQuotaScopes(rawModels: unknown, model: string | undefined): string[] {
  const options = routingModelOptions(rawModels), wanted = model?.trim();
  const entry = wanted ? options.find(o => routingModelOptionNamed(o, wanted)) : options.find(o => o.isDefault);
  return entry?.quotaScopes?.map(s => s.trim()).filter(Boolean) ?? [];
}

export type RegistrationQuotaUsage = Omit<LlmUsage, "scopedQuotaUsages"> & {
  scopedQuotaObservedAt?: string; scopedQuotaUsages?: LlmQuotaUsage[]; billingHolds?: RoutingBillingHolds;
};

export function registrationQuotaUsage(row: Record<string, unknown> | undefined, now = Date.now()): RegistrationQuotaUsage | undefined {
  const observed = clampRoutingQuotaObservedTime(time(row?.observed_at), now), expires = time(row?.expires_at);
  const scopedObserved = clampRoutingQuotaObservedTime(time(row?.scoped_observed_at), now), scopedExpires = time(row?.scoped_expires_at);
  if (!row || observed === undefined) return undefined;
  const accountCurrent = expires > now, scopedCurrent = scopedObserved !== undefined && scopedExpires > now;
  const billingScopes = registrationBillingRefusalScopeEntries(row, now), hold = row.source === "daemon";
  const accountBilling = accountCurrent && hold && storedObject(row.account_json).billingRefusal === true;
  if (!accountCurrent && !scopedCurrent && !billingScopes.length) return undefined;
  const quotaUsages = !accountCurrent || accountBilling ? [] : hold
    ? [{ percent: 100 - Number(row.remaining), resetAt: new Date(expires).toISOString() }]
    : routingQuotaUsageWindows(currentRoutingQuotaWindows(row.windows_json, now));
  const quotaObservedMs = accountCurrent ? observed : scopedCurrent ? scopedObserved : Math.max(...billingScopes.map(e => e.observedAt));
  const billingHolds: RoutingBillingHolds = compact({
    accountUntil: accountBilling ? new Date(expires).toISOString() : undefined,
    scopes: billingScopes.length ? billingScopes.map(e => ({ scope: e.scope, until: new Date(e.expiresAt).toISOString() })) : undefined,
  });
  return compact({
    quotaSource: "provider_api" as const, quotaObservedAt: new Date(quotaObservedMs).toISOString(), quotaUsages,
    scopedQuotaUsages: scopedCurrent ? routingQuotaUsageWindows(currentRoutingQuotaWindows(row.scoped_windows_json, now)) : undefined,
    scopedQuotaObservedAt: scopedCurrent ? new Date(scopedObserved).toISOString() : undefined,
    billingHolds: billingHolds.accountUntil !== undefined || (billingHolds.scopes?.length ?? 0) > 0 ? billingHolds : undefined,
    quotaAccount: accountCurrent && !hold ? parseLlmQuotaAccount(row.account_json) : undefined,
  });
}

export function registrationQuotaReading(row: Record<string, unknown> | undefined, model?: Pick<RoutingModelOption, "quotaScopes">):
  { remainingPercent: number; observedAt: string; expiresAt: string } | undefined {
  const now = Date.now();
  const observation = routingQuotaObservation(registrationQuotaUsage(row, now), now, model ? { model } : undefined);
  return observation ? { remainingPercent: observation.value, observedAt: observation.observedAt, expiresAt: observation.expiresAt } : undefined;
}

export function registrationQuotaVerdict(row: Record<string, unknown> | undefined, model?: Pick<RoutingModelOption, "quotaScopes">): RoutingQuotaVerdict {
  const now = Date.now();
  return routingQuotaVerdict(registrationQuotaUsage(row, now), now, model ? { model } : undefined);
}

export function registrationShownQuotaReading(row: Record<string, unknown> | undefined): ReturnType<typeof registrationQuotaReading> {
  const now = Date.now(), account = registrationQuotaReading(row);
  if (account) return account;
  const scopedObserved = time(row?.scoped_observed_at), scopedExpires = time(row?.scoped_expires_at);
  if (!Number.isFinite(scopedObserved) || scopedObserved > now || scopedExpires <= now) return undefined;
  const scopes = new Set((registrationQuotaUsage(row, now)?.scopedQuotaUsages ?? []).flatMap(w => w.scope ? [w.scope] : []));
  return [...scopes].flatMap(scope => registrationQuotaReading(row, { quotaScopes: [scope] }) ?? [])
    .sort((a, b) => b.remainingPercent - a.remainingPercent)[0];
}

export function registrationQuotaWindows(row: Record<string, unknown> | undefined, now = Date.now()): RoutingQuotaWindow[] {
  if (!registrationQuotaUsage(row, now)) return [];
  const account = time(row?.expires_at) > now ? currentRoutingQuotaWindows(row?.windows_json, now) : [];
  const scopedObserved = time(row?.scoped_observed_at), scopedExpires = time(row?.scoped_expires_at);
  const scoped = Number.isFinite(scopedObserved) && scopedObserved <= now && scopedExpires > now
    ? currentRoutingQuotaWindows(row?.scoped_windows_json, now) : [];
  return [...account, ...scoped];
}

export function registrationLiveQuota(reading: ReturnType<typeof registrationQuotaReading>,
  windows: readonly RoutingQuotaWindow[], account: LlmQuotaAccount | undefined): Pick<AgentRegistrationLiveState, "quota" | "balance"> {
  if (!reading) return {};
  const money = windows.length ? undefined : quotaAccountBalance(account);
  if (money) {
    return { balance: compact({ ...money, allowed: account?.allowed, observedAt: reading.observedAt, expiresAt: reading.expiresAt }) };
  }
  return { quota: compact({ ...reading, windows: windows.length ? [...windows] : undefined, account }) };
}

export interface RegistrationQuotaProbeTarget {
  ownerUserId: string; machineId: string; hostId: string; harness: string; connectionEpoch: number;
  quotaPoolId: string; configurationDigest: string; targetId: string; heldSince?: string;
}

export async function readRegistrationQuotaProbeTargets(input: {
  database: AuthorityDatabase; directory: AuthorityDatabase; placement: DatabasePlacementContext; requestId: string;
  probedWithinMs?: number; onlyUnread?: boolean;
}): Promise<RegistrationQuotaProbeTarget[]> {
  const registrations = await input.database.transaction({ requestId: input.requestId,
    operation: "registration.quota-probe.registrations", placement: input.placement, statement: "single_read" }, tx =>
    tx.query<QueryResultRow>({ name: "registration_quota_probe_registrations_v1", text: `SELECT
        r.owner_user_id,r.machine_id,r.harness FROM data.space_agent_registrations r
        JOIN data.space_members m ON m.space_id=r.space_id AND m.user_id=r.owner_user_id
        JOIN data.space_agent_registration_access a ON a.space_id=r.space_id AND a.owner_user_id=r.owner_user_id
          AND a.machine_id=r.machine_id AND a.harness=r.harness
        WHERE r.space_id=$1 AND a.grant_state='active' AND a.policy_state='enabled'
        ORDER BY r.owner_user_id,r.machine_id,r.harness LIMIT 100`, values: [input.placement.spaceId], maxRows: 100 }));
  return registrationQuotaProbeTargets(input.directory, {
    requestId: input.requestId,
    registrations: registrations.map(r => ({ ownerUserId: String(r.owner_user_id), machineId: String(r.machine_id), harness: String(r.harness) })),
    ...(input.probedWithinMs !== undefined ? { probedWithinMs: input.probedWithinMs } : {}),
    ...(input.onlyUnread ? { onlyUnread: true } : {}),
  });
}

const UNREAD_HOLD_SQL = `(q.source='daemon' AND q.expires_at>statement_timestamp()
  AND (q.scoped_observed_at IS NULL OR q.scoped_observed_at<q.observed_at))`;
const UNREAD_PROVIDER_SQL = `(q.expires_at<=statement_timestamp()
  AND (q.scoped_expires_at IS NULL OR q.scoped_expires_at<=statement_timestamp()))`;

export async function registrationQuotaProbeTargets(directory: AuthorityDatabase, input: {
  requestId: string; registrations: ReadonlyArray<{ ownerUserId: string; machineId: string; harness: string }>;
  probedWithinMs?: number; onlyUnread?: boolean;
}): Promise<RegistrationQuotaProbeTarget[]> {
  const registrations = input.registrations.slice(0, 100);
  if (!registrations.length) return [];
  const rows = await directory.transaction({ requestId: input.requestId, operation: "registration.quota-probe.daemons", statement: "single_read" },
    tx => tx.query<QueryResultRow>({
      name: "registration_quota_probe_daemons_v10", text: `SELECT requested.owner,requested.machine,requested.harness,
          e.version AS environment_version,${REGISTRATION_QUOTA_POOL_SQL} AS quota_pool_id,
          d.hostname,d.connection_epoch,CASE WHEN ${UNREAD_HOLD_SQL} OR (q.remaining=0 AND q.expires_at>statement_timestamp())
            THEN to_json(q.observed_at)#>>'{}' END AS held_since,
          $2::integer IS NOT NULL AND EXISTS (SELECT 1 FROM data.machine_daemon_commands probe
            WHERE probe.owner_user_id=requested.owner AND probe.machine_id=requested.machine
              AND probe.command_type='quota_probe'
              AND probe.created_at>statement_timestamp()-make_interval(secs=>$2::integer/1000.0)) AS recently_probed
        FROM jsonb_to_recordset($1::jsonb) AS requested(owner text,machine text,harness text)
        JOIN control.agent_registration_environments e ON e.owner_user_id=requested.owner
          AND e.machine_id=requested.machine AND e.harness=requested.harness AND e.declaration_json->'enabled'='true'::jsonb
        ${currentRegistrationQuotaJoin("q")}
        JOIN LATERAL (SELECT daemon.hostname,daemon.connection_epoch FROM data.machine_daemons daemon
          WHERE daemon.owner_user_id=requested.owner AND daemon.machine_id=requested.machine
            AND daemon.status='online' AND daemon.capabilities_json ? 'machine_quota_probe_v2'
          ORDER BY daemon.hostname LIMIT 2) d ON TRUE
        WHERE $3::boolean IS NOT TRUE OR q.owner_user_id IS NULL OR ${UNREAD_HOLD_SQL} OR ${UNREAD_PROVIDER_SQL}
        ORDER BY requested.owner,requested.machine,requested.harness,d.hostname LIMIT 200`,
      values: [JSON.stringify(registrations.map(r => ({ owner: r.ownerUserId, machine: r.machineId, harness: r.harness }))),
        input.probedWithinMs ?? null, input.onlyUnread === true], maxRows: 200 }));
  const hosts = new Map<string, number>();
  for (const row of rows) {
    const key = JSON.stringify([row.owner, row.machine, row.harness]);
    hosts.set(key, (hosts.get(key) ?? 0) + 1);
  }
  const targets: RegistrationQuotaProbeTarget[] = [];
  for (const row of rows) {
    const ownerUserId = String(row.owner), machineId = String(row.machine), harness = String(row.harness);
    const hostId = String(row.hostname ?? ""), connectionEpoch = Number(row.connection_epoch), environmentVersion = Number(row.environment_version);
    if (hosts.get(JSON.stringify([ownerUserId, machineId, harness])) !== 1 || row.recently_probed === true ||
        !Number.isSafeInteger(connectionEpoch) || connectionEpoch < 1 || !Number.isSafeInteger(environmentVersion) || environmentVersion < 1) continue;
    targets.push(compact({
      ownerUserId, machineId, hostId, harness, connectionEpoch, quotaPoolId: String(row.quota_pool_id),
      configurationDigest: await registrationQuotaProbeDigest({ ownerUserId, machineId, harness, environmentVersion }),
      targetId: `${REGISTRATION_QUOTA_PROBE_TARGET_PREFIX}${harness}`,
      heldSince: typeof row.held_since === "string" ? row.held_since : undefined,
    }));
  }
  return targets;
}

export async function registrationQuotaRetryProbes(directory: AuthorityDatabase, input: {
  requestId: string; targets: readonly RegistrationQuotaProbeTarget[]; since: string;
}) {
  if (!input.targets.length) return [];
  const rows = await directory.transaction({ requestId: input.requestId, operation: "registration.quota-probe.retries", statement: "single_read" },
    tx => tx.query<QueryResultRow>({
      name: "registration_quota_retry_probes_v1",
      text: `SELECT t.idx,p.created_at,p.status,p.reason,p.attempts
        FROM jsonb_to_recordset($1::jsonb) AS t(idx integer,owner text,machine text,host text,epoch text,target text,digest text,pool text)
        LEFT JOIN LATERAL (
          SELECT recent.*,count(*) OVER () AS attempts FROM (
            SELECT c.created_at,c.status,c.result_json#>>'{probe,results,0,reason}' AS reason
            FROM data.machine_daemon_commands c
            WHERE c.owner_user_id=t.owner AND c.machine_id=t.machine AND c.hostname=t.host
              AND c.command_type='quota_probe' AND c.created_at>=$2::timestamptz
              AND c.payload_json#>>'{probe,fresh}'='true' AND c.payload_json#>>'{probe,connectionEpoch}'=t.epoch
              AND c.payload_json#>>'{probe,targets,0,targetId}'=t.target AND c.payload_json#>>'{probe,targets,0,configurationDigest}'=t.digest
            ORDER BY c.created_at DESC LIMIT 4
          ) recent ORDER BY recent.created_at DESC LIMIT 1
        ) p ON TRUE
        LEFT JOIN control.registration_quota_observations q ON q.owner_user_id=t.owner AND q.quota_pool_id=t.pool
        WHERE p.created_at IS NULL OR q.source IS DISTINCT FROM 'provider' OR q.observed_at<p.created_at`,
      values: [JSON.stringify(input.targets.map((e, idx) => ({ idx, owner: e.ownerUserId, machine: e.machineId, host: e.hostId,
        epoch: e.connectionEpoch, target: e.targetId, digest: e.configurationDigest, pool: e.quotaPoolId }))), input.since], maxRows: 100,
    }));
  return rows.map(row => ({
    entry: input.targets[Number(row.idx)]!, attempts: Number(row.attempts ?? 0), issuedAt: time(row.created_at),
    transient: row.status === "completed" && row.reason === "provider_unavailable",
    pending: row.status === "pending" || row.status === "leased",
  }));
}

const registrationQuotaProbeDigest = (input: { ownerUserId: string; machineId: string; harness: string; environmentVersion: number }) =>
  digestCanonicalCloneCborV1({ kind: "registration-quota-probe", ...input });

export { ACCOUNT_QUOTA_SCOPE, UNRESOLVED_QUOTA_SCOPE } from "@xmatrix/protocol";
export interface RegistrationQuotaPoolKey { ownerUserId: string; quotaPoolId: string }
export const QUOTA_WAITER_RECONCILE_PAGE_SIZE = 128;

export async function lockRegistrationQuotaPools(tx: DatabaseTransaction, pools: readonly RegistrationQuotaPoolKey[]): Promise<RegistrationQuotaPoolKey[]> {
  const unique = [...new Map(pools.map(p => [`${p.ownerUserId.length}:${p.ownerUserId}:${p.quotaPoolId}`, p])).values()]
    .sort((a, b) => a.ownerUserId < b.ownerUserId ? -1 : a.ownerUserId > b.ownerUserId ? 1
      : a.quotaPoolId < b.quotaPoolId ? -1 : a.quotaPoolId > b.quotaPoolId ? 1 : 0);
  if (!unique.length) return [];
  await tx.query({
    name: "registration_quota_pools_lock_v1",
    text: `WITH ordered AS MATERIALIZED (
        SELECT p.owner, p.pool FROM jsonb_to_recordset($1::jsonb) AS p(owner text, pool text) ORDER BY p.owner, p.pool
      ) SELECT pg_advisory_xact_lock(hashtextextended('registration_quota_pool:' || length(owner)::text || ':' || owner || ':' || pool, 0)) FROM ordered`,
    values: [JSON.stringify(unique.map(p => ({ owner: p.ownerUserId, pool: p.quotaPoolId })))], maxRows: unique.length,
  });
  return unique;
}

export async function readCurrentRegistrationQuotaPoolObservation(tx: DatabaseTransaction, ownerUserId: string, quotaPoolId: string): Promise<QueryResultRow | undefined> {
  return (await tx.query<QueryResultRow>({
    name: "registration_quota_pool_obs_read_v1",
    text: `SELECT ${registrationQuotaColumns("q")} FROM control.registration_quota_observations q
      WHERE q.owner_user_id=$1 AND q.quota_pool_id=$2 AND ${currentRegistrationQuotaSql("q")}`,
    values: [ownerUserId, quotaPoolId], maxRows: 1,
  }))[0];
}

export async function recordPoolReconciliationTransition(tx: DatabaseTransaction, ownerUserId: string, quotaPoolId: string, open: boolean): Promise<void> {
  await tx.query({
    name: open ? "registration_quota_pool_reconcile_arm_v1" : "registration_quota_pool_reconcile_clear_v1",
    text: `INSERT INTO control.registration_quota_pool_reconciliations
        (owner_user_id,quota_pool_id,observation_revision,reconcile_needed_revision,reconciled_revision,reconcile_cursor_channel_id,updated_at)
      VALUES ($1,$2,1,${open ? "1" : "0"},0,NULL,clock_timestamp())
      ON CONFLICT (owner_user_id,quota_pool_id) DO UPDATE SET
        observation_revision=registration_quota_pool_reconciliations.observation_revision + 1,
        ${open ? "reconcile_needed_revision=registration_quota_pool_reconciliations.observation_revision + 1"
          : "reconciled_revision=registration_quota_pool_reconciliations.reconcile_needed_revision"},
        reconcile_cursor_channel_id=NULL, updated_at=clock_timestamp()`,
    values: [ownerUserId, quotaPoolId], maxRows: 0,
  });
}

function ackPoolReconciliation(tx: DatabaseTransaction, ownerUserId: string, quotaPoolId: string) {
  return tx.query({
    name: "registration_quota_pool_reconcile_ack_v1",
    text: `UPDATE control.registration_quota_pool_reconciliations
      SET reconciled_revision=reconcile_needed_revision,reconcile_cursor_channel_id=NULL,updated_at=clock_timestamp()
      WHERE owner_user_id=$1 AND quota_pool_id=$2`,
    values: [ownerUserId, quotaPoolId], maxRows: 0,
  });
}

async function lookupQuotaPoolId(tx: DatabaseTransaction, name: string, ownerUserId: string, machineId: string, harness: string): Promise<string | undefined> {
  const [pool] = await tx.query<QueryResultRow>({
    name, text: `SELECT ${REGISTRATION_QUOTA_POOL_SQL} AS quota_pool_id
      FROM control.agent_registration_environments e WHERE e.owner_user_id=$1 AND e.machine_id=$2 AND e.harness=$3`,
    values: [ownerUserId, machineId, harness], maxRows: 1,
  });
  return pool ? String(pool.quota_pool_id) : undefined;
}

export async function reconcileRegistrationQuotaPoolPage(tx: DatabaseTransaction, input: {
  ownerUserId: string; quotaPoolId: string; pageSize?: number; observation?: QueryResultRow;
}): Promise<{ readied: number; hasReady: boolean; more: boolean }> {
  const pageSize = Math.min(Math.max(Math.trunc(input.pageSize ?? QUOTA_WAITER_RECONCILE_PAGE_SIZE), 1), 256);
  const obs = input.observation ?? await readCurrentRegistrationQuotaPoolObservation(tx, input.ownerUserId, input.quotaPoolId);
  const [state] = await tx.query<QueryResultRow>({
    name: "registration_quota_pool_reconcile_read_v1",
    text: `SELECT reconcile_needed_revision,reconciled_revision,reconcile_cursor_channel_id
      FROM control.registration_quota_pool_reconciliations WHERE owner_user_id=$1 AND quota_pool_id=$2 FOR UPDATE`,
    values: [input.ownerUserId, input.quotaPoolId], maxRows: 1,
  });
  if (!obs || registrationQuotaVerdict(obs).state === "usedUp") {
    if (state && (Number(state.reconcile_needed_revision) > Number(state.reconciled_revision) || state.reconcile_cursor_channel_id !== null)) {
      await ackPoolReconciliation(tx, input.ownerUserId, input.quotaPoolId);
    }
    return { readied: 0, hasReady: false, more: false };
  }
  const cursor = typeof state?.reconcile_cursor_channel_id === "string" ? state.reconcile_cursor_channel_id : null;
  const candidates = await tx.query<QueryResultRow>({
    name: "registration_quota_pool_waiters_page_v1",
    text: `SELECT channel_id FROM control.registration_quota_waiters
      WHERE owner_user_id=$1 AND quota_pool_id=$2 AND ready_at IS NULL AND expires_at>statement_timestamp()
        AND refused_through<$3::timestamptz AND ($4::text IS NULL OR channel_id>$4)
      ORDER BY channel_id ASC LIMIT $5`,
    values: [input.ownerUserId, input.quotaPoolId, obs.observed_at, cursor, pageSize], maxRows: pageSize,
  });
  let readied = 0;
  if (candidates.length) {
    const channelIds = candidates.map(r => String(r.channel_id));
    const updated = await tx.query<QueryResultRow>({
      name: "registration_quota_pool_waiters_ready_v1",
      text: `UPDATE control.registration_quota_waiters SET ready_at=clock_timestamp(),ready_token=gen_random_uuid()
        WHERE owner_user_id=$1 AND quota_pool_id=$2 AND channel_id=ANY($3::text[]) AND ready_at IS NULL RETURNING channel_id`,
      values: [input.ownerUserId, input.quotaPoolId, channelIds], maxRows: channelIds.length,
    });
    readied = updated.length;
  }
  const more = candidates.length >= pageSize;
  if (state) {
    if (more) {
      await tx.query({
        name: "registration_quota_pool_reconcile_cursor_v1",
        text: "UPDATE control.registration_quota_pool_reconciliations SET reconcile_cursor_channel_id=$3,updated_at=clock_timestamp() WHERE owner_user_id=$1 AND quota_pool_id=$2",
        values: [input.ownerUserId, input.quotaPoolId, String(candidates[candidates.length - 1]!.channel_id)], maxRows: 0,
      });
    } else if (Number(state.reconcile_needed_revision) > Number(state.reconciled_revision) || cursor !== null) {
      await ackPoolReconciliation(tx, input.ownerUserId, input.quotaPoolId);
    }
  }
  const hasReady = readied > 0 || (await tx.query<QueryResultRow>({
    name: "registration_quota_pool_has_ready_v1",
    text: "SELECT 1 FROM control.registration_quota_waiters WHERE owner_user_id=$1 AND quota_pool_id=$2 AND ready_at IS NOT NULL AND expires_at>statement_timestamp() LIMIT 1",
    values: [input.ownerUserId, input.quotaPoolId], maxRows: 1,
  })).length > 0;
  return { readied, hasReady, more };
}

/** Persists one owner's provider reading, merging windows and arming per-pool waiter reconciliation. */
export async function upsertRegistrationQuotaObservation(tx: DatabaseTransaction, input: {
  ownerUserId: string; quotaPoolId: string; record: RoutingQuotaRecord; freshProbe?: boolean;
}): Promise<boolean> {
  await lockRegistrationQuotaPools(tx, [{ ownerUserId: input.ownerUserId, quotaPoolId: input.quotaPoolId }]);
  const incoming = input.record, incomingAccountExpiry = routingQuotaAccountPartExpiry(incoming);
  const incomingScopedExpiry = incoming.scoped?.expiresAt ?? null;
  let effectiveAccountRemaining = incoming.account?.value ?? 100;

  for (let attempt = 0; attempt < 2; attempt++) {
    const inserted = await tx.query<QueryResultRow>({ name: "registration_quota_observe_insert_v2", text: `INSERT INTO
        control.registration_quota_observations ${OBS_COLS_SQL}
      SELECT $1,$2,$3,LEAST($4::timestamptz,statement_timestamp()),$5::timestamptz,'provider',$6::jsonb,$7::jsonb,$8::jsonb,
        CASE WHEN $9::timestamptz IS NULL THEN NULL ELSE LEAST($9::timestamptz,statement_timestamp()) END,$10::timestamptz
      WHERE $4::timestamptz<=statement_timestamp()+($11::integer*interval '1 millisecond')
        AND GREATEST($5::timestamptz,$10::timestamptz)>statement_timestamp()
      ON CONFLICT (owner_user_id,quota_pool_id) DO NOTHING RETURNING 1 AS inserted`,
    values: [input.ownerUserId, input.quotaPoolId, incoming.account?.value ?? 100, incoming.observedAt, incomingAccountExpiry,
      incoming.windows.length ? JSON.stringify(incoming.windows) : null, incoming.quotaAccount ? JSON.stringify(incoming.quotaAccount) : null,
      incoming.scoped ? JSON.stringify(incoming.scoped.windows) : null, incoming.scoped ? incoming.observedAt : null,
      incomingScopedExpiry, ROUTING_QUOTA_MAX_CLOCK_SKEW_MS], maxRows: 1 });
    if (inserted.length > 0) break;

    const [existing] = await tx.query<QueryResultRow>({ name: "registration_quota_observe_lock_v1", text: `SELECT
        to_json(statement_timestamp())#>>'{}' AS server_now,source,remaining,
        to_json(observed_at)#>>'{}' AS observed_at,to_json(expires_at)#>>'{}' AS expires_at,
        windows_json,account_json,scoped_windows_json,
        to_json(scoped_observed_at)#>>'{}' AS scoped_observed_at,to_json(scoped_expires_at)#>>'{}' AS scoped_expires_at
      FROM control.registration_quota_observations WHERE owner_user_id=$1 AND quota_pool_id=$2 FOR UPDATE`,
    values: [input.ownerUserId, input.quotaPoolId], maxRows: 1 });
    if (!existing) continue;

    const serverNow = time(existing.server_now);
    const clampedObserved = clampRoutingQuotaObservedTime(Date.parse(incoming.observedAt), serverNow);
    const maxExpiry = Math.max(Date.parse(incomingAccountExpiry), incomingScopedExpiry ? Date.parse(incomingScopedExpiry) : -Infinity);
    if (clampedObserved === undefined || !(maxExpiry > serverNow)) { effectiveAccountRemaining = Number(existing.remaining); break; }

    let record = incoming, explainsHold = false;
    const existingObserved = time(existing.observed_at), existingExpires = time(existing.expires_at);
    const existingAccountObj = storedObject(existing.account_json), existingIsBillingHold = existingAccountObj.billingRefusal === true;
    const existingScopedObserved = time(existing.scoped_observed_at);
    const freshProbe = input.freshProbe === true && record.quotaAccount?.allowed !== false;
    const recovered = freshProbe && clampedObserved > existingObserved
      && (!Number.isFinite(existingScopedObserved) || clampedObserved > existingScopedObserved)
      && (record.scoped !== undefined || !currentRoutingQuotaWindows(existing.scoped_windows_json, serverNow).length)
      && (record.account ? record.account.value > 0 : Boolean(record.scoped?.windows.length))
      && !record.scoped?.windows.some(w => w.usedPercent >= 100);
    if (!recovered && record.scoped && existing.source === "daemon" && existingExpires > serverNow && !existingIsBillingHold && existingObserved <= clampedObserved) {
      const narrowed = attributeRoutingQuotaRefusal(record, existingExpires, serverNow);
      if (narrowed) { record = narrowed.record; explainsHold = true; }
    }
    const liftsBillingHold = existingIsBillingHold && record.quotaAccount?.allowed === true;
    const accountPartNewer = clampedObserved >= existingObserved
      && (existing.source !== "daemon" || existingExpires <= serverNow || liftsBillingHold || (!existingIsBillingHold && (explainsHold || recovered)));
    const scopedPartNewer = record.scoped !== undefined && (!Number.isFinite(existingScopedObserved) || clampedObserved >= existingScopedObserved);
    if (!accountPartNewer && !scopedPartNewer) { effectiveAccountRemaining = Number(existing.remaining); break; }

    const clampedObservedIso = new Date(clampedObserved).toISOString();
    const mergePart = (windows: RoutingQuotaRecord["windows"], stored: unknown, observed: number) =>
      mergeRoutingQuotaWindows(windows, stored, { now: serverNow, sameTime: observed === clampedObserved, freshProbe });
    const merged = routingQuotaRecordWithWindows({ ...record, observedAt: clampedObservedIso },
      mergePart(record.windows, existing.windows_json, existingObserved),
      record.scoped && mergePart(record.scoped.windows, existing.scoped_windows_json, existingScopedObserved), serverNow);
    if (!merged) { effectiveAccountRemaining = Number(existing.remaining); break; }

    const next = {
      remaining: accountPartNewer ? (merged.account?.value ?? 100) : Number(existing.remaining),
      observedAt: accountPartNewer ? clampedObservedIso : String(existing.observed_at),
      expiresAt: accountPartNewer ? routingQuotaAccountPartExpiry(merged) : String(existing.expires_at),
      source: accountPartNewer ? "provider" : String(existing.source),
      windowsJson: accountPartNewer ? (merged.windows.length ? merged.windows : null) : existing.windows_json,
      accountJson: accountPartNewer
        ? ("billingRefusalScopes" in existingAccountObj ? { ...record.quotaAccount, billingRefusalScopes: existingAccountObj.billingRefusalScopes } : record.quotaAccount ?? null)
        : existing.account_json,
      scopedWindowsJson: scopedPartNewer && merged.scoped ? merged.scoped.windows : existing.scoped_windows_json,
      scopedObservedAt: scopedPartNewer && merged.scoped ? clampedObservedIso : (existing.scoped_observed_at ? String(existing.scoped_observed_at) : null),
      scopedExpiresAt: scopedPartNewer && merged.scoped ? (merged.scoped.expiresAt ?? null) : (existing.scoped_expires_at ? String(existing.scoped_expires_at) : null),
    };
    effectiveAccountRemaining = next.remaining;
    const jsonOrNull = (v: unknown) => v === null ? null : JSON.stringify(v);
    await tx.query({ name: "registration_quota_observe_update_v1", text: `UPDATE control.registration_quota_observations
      SET remaining=$3,observed_at=$4::timestamptz,expires_at=$5::timestamptz,source=$6,
        windows_json=$7::jsonb,account_json=$8::jsonb,scoped_windows_json=$9::jsonb,
        scoped_observed_at=$10::timestamptz,scoped_expires_at=$11::timestamptz
      WHERE owner_user_id=$1 AND quota_pool_id=$2`,
    values: [input.ownerUserId, input.quotaPoolId, next.remaining, next.observedAt, next.expiresAt, next.source,
      jsonOrNull(next.windowsJson), jsonOrNull(next.accountJson), jsonOrNull(next.scopedWindowsJson),
      next.scopedObservedAt, next.scopedExpiresAt], maxRows: 0 });
    break;
  }

  const current = await readCurrentRegistrationQuotaPoolObservation(tx, input.ownerUserId, input.quotaPoolId);
  if (!current) return false;
  const poolOpen = effectiveAccountRemaining > 0 && registrationQuotaVerdict(current).state !== "usedUp";
  await recordPoolReconciliationTransition(tx, input.ownerUserId, input.quotaPoolId, poolOpen);
  if (!poolOpen) return false;
  const page = await reconcileRegistrationQuotaPoolPage(tx, { ownerUserId: input.ownerUserId, quotaPoolId: input.quotaPoolId, observation: current });
  return page.readied > 0 || page.hasReady || page.more;
}

export async function recordRegistrationQuotaProbeResult(tx: DatabaseTransaction, input: {
  ownerUserId: string; machineId: string; hostId: string; issued: RoutingQuotaProbeRequest; result: unknown; now: number;
}): Promise<number> {
  const readings = routingQuotaProbeObservations(input.result, input.issued, input.now);
  let recorded = 0;
  for (const reading of readings) {
    if (!reading.targetId.startsWith(REGISTRATION_QUOTA_PROBE_TARGET_PREFIX)) continue;
    const harness = reading.targetId.slice(REGISTRATION_QUOTA_PROBE_TARGET_PREFIX.length);
    const row = (await tx.query<QueryResultRow>({ name: "registration_quota_probe_result_target_v1", text: `SELECT
        e.version AS environment_version,${REGISTRATION_QUOTA_POOL_SQL} AS quota_pool_id
        FROM control.agent_registration_environments e WHERE e.owner_user_id=$1 AND e.machine_id=$2 AND e.harness=$3`,
    values: [input.ownerUserId, input.machineId, harness], maxRows: 1 }))[0];
    if (!row) continue;
    const digest = await registrationQuotaProbeDigest({ ownerUserId: input.ownerUserId, machineId: input.machineId, harness, environmentVersion: Number(row.environment_version) });
    if (digest !== reading.configurationDigest) continue;
    await upsertRegistrationQuotaObservation(tx, { ownerUserId: input.ownerUserId, quotaPoolId: String(row.quota_pool_id),
      record: reading.record, freshProbe: input.issued.fresh === true });
    recorded++;
  }
  const ungranted = input.issued.accessGrants
    ? parseRoutingQuotaProbeResponse(input.result, input.issued, input.now).results
      .filter(r => r.status === "unavailable" && r.reason === "not_granted" && r.targetId.startsWith(REGISTRATION_QUOTA_PROBE_TARGET_PREFIX))
      .map(r => r.targetId.slice(REGISTRATION_QUOTA_PROBE_TARGET_PREFIX.length))
    : [];
  if (ungranted.length) await clearUngrantedRegistrationQuota(tx, { ownerUserId: input.ownerUserId, machineId: input.machineId, harnesses: ungranted });
  return recorded;
}

function lockedHarnessQuotaPoolsSql(mutation: string): string {
  return `WITH pools AS MATERIALIZED (
    SELECT DISTINCT ${REGISTRATION_QUOTA_POOL_SQL} AS quota_pool_id
    FROM control.agent_registration_environments e WHERE e.owner_user_id=$1 AND e.machine_id=$2 AND e.harness=ANY($3::text[])
  ), ordered AS MATERIALIZED (SELECT quota_pool_id FROM pools ORDER BY quota_pool_id),
  locked AS MATERIALIZED (
    SELECT pg_advisory_xact_lock(hashtextextended('registration_quota_pool:' || length($1::text)::text || ':' || $1::text || ':' || quota_pool_id, 0)) FROM ordered
  ), ${mutation}
  SELECT count(*)::int AS cleared FROM changed`;
}

export async function clearUngrantedRegistrationQuota(tx: DatabaseTransaction, input: {
  ownerUserId: string; machineId: string; harnesses: readonly string[];
}): Promise<number> {
  if (!input.harnesses.length) return 0;
  const [row] = await tx.query<QueryResultRow>({ name: "registration_quota_ungranted_apply_v1",
    text: lockedHarnessQuotaPoolsSql(`removed AS (
    DELETE FROM control.registration_quota_observations o USING ordered
    WHERE o.owner_user_id=$1 AND o.quota_pool_id=ordered.quota_pool_id AND o.source='provider'
      AND NOT COALESCE(o.account_json ? 'billingRefusalScopes', FALSE) AND (SELECT count(*) FROM locked) >= 0
    RETURNING o.quota_pool_id
  ), kept AS (
    UPDATE control.registration_quota_observations o SET remaining=100,
      observed_at=statement_timestamp()-interval '1 millisecond',expires_at=statement_timestamp(),
      windows_json=NULL,scoped_windows_json=NULL,scoped_observed_at=NULL,scoped_expires_at=NULL,
      account_json=jsonb_build_object('billingRefusalScopes',o.account_json->'billingRefusalScopes')
    FROM ordered
    WHERE o.owner_user_id=$1 AND o.quota_pool_id=ordered.quota_pool_id AND o.source='provider'
      AND COALESCE(o.account_json ? 'billingRefusalScopes', FALSE)
      AND (o.windows_json IS NOT NULL OR o.scoped_windows_json IS NOT NULL OR o.remaining<>100)
      AND (SELECT count(*) FROM locked) >= 0
    RETURNING o.quota_pool_id
  ), stripped AS (
    UPDATE control.registration_quota_observations o SET windows_json=NULL,scoped_windows_json=NULL,scoped_observed_at=NULL,scoped_expires_at=NULL
    FROM ordered
    WHERE o.owner_user_id=$1 AND o.quota_pool_id=ordered.quota_pool_id AND o.source='daemon'
      AND (o.windows_json IS NOT NULL OR o.scoped_windows_json IS NOT NULL) AND (SELECT count(*) FROM locked) >= 0
    RETURNING o.quota_pool_id
  ), changed AS (SELECT quota_pool_id FROM removed UNION ALL SELECT quota_pool_id FROM kept UNION ALL SELECT quota_pool_id FROM stripped)`),
    values: [input.ownerUserId, input.machineId, [...input.harnesses]], maxRows: 1 });
  return Number(row?.cleared ?? 0);
}

export async function clearRegistrationQuotaForAccountChange(tx: DatabaseTransaction, input: {
  ownerUserId: string; machineId: string; harnesses: readonly string[];
}): Promise<number> {
  if (!input.harnesses.length) return 0;
  const [row] = await tx.query<QueryResultRow>({ name: "registration_quota_account_change_apply_v1",
    text: lockedHarnessQuotaPoolsSql(`changed AS (
    DELETE FROM control.registration_quota_observations o USING ordered
    WHERE o.owner_user_id=$1 AND o.quota_pool_id=ordered.quota_pool_id AND (SELECT count(*) FROM locked) >= 0
    RETURNING o.quota_pool_id
  )`), values: [input.ownerUserId, input.machineId, [...input.harnesses]], maxRows: 1 });
  return Number(row?.cleared ?? 0);
}

export function ungrantedHarnesses(items: readonly { id: string; quotaAccess?: string }[]): string[] {
  return items.filter(item => item.quotaAccess !== undefined && item.quotaAccess !== "granted").map(item => item.id);
}

const REGISTRATION_USAGE_LIMIT_DEFAULT_HOLD = "1 hour";
const REGISTRATION_USAGE_LIMIT_MIN_HOLD = "5 minutes";
const REGISTRATION_USAGE_LIMIT_MAX_HOLD = "7 days";
const REGISTRATION_BILLING_REFUSAL_HOLD = "365 days";

export type RegistrationUsageLimit = { quotaPoolId: string; limitedUntil?: string } & (
  | { usedUp: "account" } | { usedUp: "scope"; scope: string } | { usedUp: "unresolved" });

export async function recordRegistrationUsageLimit(tx: DatabaseTransaction, input: {
  ownerUserId: string; machineId: string; harness: string; resetsAt?: string; quotaScope?: string;
  quotaScopeReason?: string; usage?: unknown; billingRefusal?: boolean;
}): Promise<RegistrationUsageLimit | undefined> {
  const now = Date.now(), reset = input.resetsAt ? Date.parse(input.resetsAt) : NaN;
  const quotaPoolId = await lookupQuotaPoolId(tx, "registration_usage_limit_pool_v1", input.ownerUserId, input.machineId, input.harness);
  if (!quotaPoolId) return undefined;
  await lockRegistrationQuotaPools(tx, [{ ownerUserId: input.ownerUserId, quotaPoolId }]);
  if (input.billingRefusal) {
    const scope = input.quotaScope?.trim();
    if (scope && scope !== ACCOUNT_QUOTA_SCOPE && scope !== UNRESOLVED_QUOTA_SCOPE) {
      const legacyHold = "o.source='daemon' AND COALESCE((o.account_json->>'billingRefusal')::boolean,FALSE)";
      const entry = `jsonb_build_object($3::text,jsonb_build_object('observedAt',to_json(statement_timestamp())#>>'{}','expiresAt',to_json(statement_timestamp()+interval '${REGISTRATION_BILLING_REFUSAL_HOLD}')#>>'{}'))`;
      const rows = await tx.query<QueryResultRow>({ name: "registration_usage_limit_billing_scope_v1", text: `INSERT INTO
          control.registration_quota_observations AS o ${OBS_COLS_SQL}
          SELECT $1,$2,100,statement_timestamp()-interval '1 millisecond',statement_timestamp(),'provider',NULL,
            jsonb_build_object('billingRefusalScopes',${entry}),NULL,NULL,NULL
        ON CONFLICT (owner_user_id,quota_pool_id) DO UPDATE SET
          remaining=CASE WHEN ${legacyHold} THEN 100 ELSE o.remaining END,
          observed_at=CASE WHEN ${legacyHold} THEN statement_timestamp()-interval '1 millisecond' ELSE o.observed_at END,
          expires_at=CASE WHEN ${legacyHold} THEN statement_timestamp() ELSE o.expires_at END,
          source=CASE WHEN ${legacyHold} THEN 'provider' ELSE o.source END,
          account_json=(CASE WHEN ${legacyHold} THEN COALESCE(o.account_json,'{}'::jsonb)-'billingRefusal'
            ELSE COALESCE(o.account_json,'{}'::jsonb) END) || jsonb_build_object('billingRefusalScopes',
            COALESCE((SELECT jsonb_object_agg(e.key,e.value)
              FROM jsonb_each(CASE WHEN jsonb_typeof(o.account_json->'billingRefusalScopes')='object'
                THEN o.account_json->'billingRefusalScopes' ELSE '{}'::jsonb END) e
              WHERE lower(btrim(e.key))<>lower($3::text)),'{}'::jsonb) || ${entry})
        RETURNING to_json(statement_timestamp()+interval '${REGISTRATION_BILLING_REFUSAL_HOLD}')#>>'{}' AS expires_at`,
      values: [input.ownerUserId, quotaPoolId, scope], maxRows: 1 });
      return compact({ quotaPoolId, limitedUntil: optIso(rows[0]?.expires_at), usedUp: "scope" as const, scope });
    }
    const rows = await tx.query<QueryResultRow>({ name: "registration_usage_limit_billing_v1", text: `INSERT INTO
        control.registration_quota_observations AS o ${OBS_COLS_SQL}
        SELECT $1,$2,0,statement_timestamp(),statement_timestamp()+interval '${REGISTRATION_BILLING_REFUSAL_HOLD}',
          'daemon',NULL,'{"billingRefusal":true}'::jsonb,NULL,NULL,NULL
      ON CONFLICT (owner_user_id,quota_pool_id) DO UPDATE SET remaining=EXCLUDED.remaining,observed_at=EXCLUDED.observed_at,
        expires_at=EXCLUDED.expires_at,source=EXCLUDED.source,windows_json=NULL,account_json=EXCLUDED.account_json,
        scoped_windows_json=NULL,scoped_observed_at=NULL,scoped_expires_at=NULL WHERE EXCLUDED.observed_at>=o.observed_at
      RETURNING to_json(expires_at)#>>'{}' AS expires_at`, values: [input.ownerUserId, quotaPoolId], maxRows: 1 });
    if (rows[0]) await recordPoolReconciliationTransition(tx, input.ownerUserId, quotaPoolId, false);
    return compact({ quotaPoolId, limitedUntil: optIso(rows[0]?.expires_at), usedUp: "account" as const });
  }
  const record = input.usage === undefined ? undefined : routingQuotaRecord(input.usage, now, input.harness);
  const scope = input.quotaScope?.trim() || undefined, scopeReason = input.quotaScopeReason?.trim() || undefined;
  const attributed = record?.scoped && Number.isFinite(reset) && scope !== UNRESOLVED_QUOTA_SCOPE
    ? attributeRoutingQuotaRefusal(record, reset, now, scope) : undefined;
  if (attributed) {
    await upsertRegistrationQuotaObservation(tx, { ownerUserId: input.ownerUserId, quotaPoolId, record: attributed.record });
    const limitedUntil = new Date(reset).toISOString();
    return attributed.usedUp === "account" ? { quotaPoolId, limitedUntil, usedUp: "account" }
      : { quotaPoolId, limitedUntil, usedUp: "scope", scope: attributed.scope };
  }
  if (record) await upsertRegistrationQuotaObservation(tx, { ownerUserId: input.ownerUserId, quotaPoolId, record });
  const rows = await tx.query<QueryResultRow>({ name: "registration_usage_limit_observe_v4", text: `INSERT INTO
      control.registration_quota_observations AS o (owner_user_id,quota_pool_id,remaining,observed_at,expires_at,source,windows_json,account_json)
      SELECT $1,$2,0,statement_timestamp(),LEAST(GREATEST(
          COALESCE($3::timestamptz,statement_timestamp()+interval '${REGISTRATION_USAGE_LIMIT_DEFAULT_HOLD}'),
          statement_timestamp()+interval '${REGISTRATION_USAGE_LIMIT_MIN_HOLD}'),
        statement_timestamp()+interval '${REGISTRATION_USAGE_LIMIT_MAX_HOLD}'),'daemon',NULL,NULL
    ON CONFLICT (owner_user_id,quota_pool_id) DO UPDATE SET remaining=EXCLUDED.remaining,observed_at=EXCLUDED.observed_at,
      expires_at=EXCLUDED.expires_at,source=EXCLUDED.source,
      windows_json=CASE WHEN o.expires_at>statement_timestamp() THEN o.windows_json ELSE NULL END,account_json=EXCLUDED.account_json
      WHERE EXCLUDED.observed_at>=o.observed_at
    RETURNING to_json(expires_at)#>>'{}' AS expires_at`,
  values: [input.ownerUserId, quotaPoolId, Number.isFinite(reset) ? new Date(reset).toISOString() : null], maxRows: 1 });
  if (rows[0]) await recordPoolReconciliationTransition(tx, input.ownerUserId, quotaPoolId, false);
  const scopeAware = Boolean(scope || scopeReason || record?.scoped);
  return compact({ quotaPoolId, limitedUntil: optIso(rows[0]?.expires_at),
    usedUp: (!scopeAware || scope === ACCOUNT_QUOTA_SCOPE ? "account" : "unresolved") as "account" | "unresolved" });
}

export async function clearRegistrationAccountHold(directory: AuthorityDatabase, input: {
  requestId: string; ownerUserId: string; machineId: string; harness: string; scopes?: readonly string[];
}): Promise<boolean> {
  const scopes = [...new Set((input.scopes ?? []).map(s => s.trim().toLowerCase()).filter(Boolean))];
  return directory.transaction({ requestId: input.requestId, operation: "registration.account-hold.clear" }, async tx => {
    const quotaPoolId = await lookupQuotaPoolId(tx, "registration_account_hold_pool_v1", input.ownerUserId, input.machineId, input.harness);
    if (quotaPoolId) await lockRegistrationQuotaPools(tx, [{ ownerUserId: input.ownerUserId, quotaPoolId }]);
    const rows = await tx.query<QueryResultRow>({ name: "registration_account_hold_clear_v1", text: `DELETE FROM
        control.registration_quota_observations o USING control.agent_registration_environments e
      WHERE e.owner_user_id=$1 AND e.machine_id=$2 AND e.harness=$3 AND o.owner_user_id=e.owner_user_id
        AND o.quota_pool_id=${REGISTRATION_QUOTA_POOL_SQL} AND o.source='daemon'
        AND COALESCE((o.account_json->>'billingRefusal')::boolean,FALSE)
      RETURNING o.quota_pool_id`, values: [input.ownerUserId, input.machineId, input.harness], maxRows: 1 });
    let cleared = Boolean(rows[0]);
    if (scopes.length) {
      const scopedRows = await tx.query<QueryResultRow>({ name: "registration_scoped_billing_hold_clear_v1", text: `WITH kept AS (
          SELECT o.owner_user_id,o.quota_pool_id,
            (SELECT jsonb_object_agg(kv.key,kv.value) FROM jsonb_each(o.account_json->'billingRefusalScopes') kv
              WHERE lower(btrim(kv.key))<>ALL($4::text[])) AS remaining_scopes,
            o.account_json-'billingRefusalScopes' AS base_account
          FROM control.registration_quota_observations o
          JOIN control.agent_registration_environments e ON o.owner_user_id=e.owner_user_id AND o.quota_pool_id=${REGISTRATION_QUOTA_POOL_SQL}
          WHERE e.owner_user_id=$1 AND e.machine_id=$2 AND e.harness=$3 AND o.account_json ? 'billingRefusalScopes'
            AND jsonb_typeof(o.account_json->'billingRefusalScopes')='object'
            AND EXISTS (SELECT 1 FROM jsonb_object_keys(o.account_json->'billingRefusalScopes') k WHERE lower(btrim(k))=ANY($4::text[]))
          FOR UPDATE OF o
        )
        UPDATE control.registration_quota_observations o
        SET account_json=CASE WHEN kept.remaining_scopes IS NOT NULL THEN kept.base_account||jsonb_build_object('billingRefusalScopes',kept.remaining_scopes)
          WHEN kept.base_account='{}'::jsonb THEN NULL ELSE kept.base_account END
        FROM kept WHERE o.owner_user_id=kept.owner_user_id AND o.quota_pool_id=kept.quota_pool_id
        RETURNING o.quota_pool_id`, values: [input.ownerUserId, input.machineId, input.harness, scopes], maxRows: 1 });
      cleared = cleared || Boolean(scopedRows[0]);
    }
    return cleared;
  });
}
