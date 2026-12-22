import type { QueryResultRow } from "pg";
import { SPACE_CONNECTOR, encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "@xmatrix/protocol";
import {
  checkAppSpaceRole, collectGithubInstallationsTouched,
  extractGithubInstallationIdsJson, normalizeAppSpaceFeedRefs, normalizeAppStringArrayJson,
  normalizeGithubSourceKind, parseAppPageCursor, planAppPutRelationJson, planAppUpsertJson,
  projectAppConnectionViewsJson, projectAppConnectorEventRoutesJson, projectAppExecutionViewJson,
  projectAppGithubSubscriptionRoutesJson, projectAppOauthEventConnectionsJson, projectAppRelationJson,
  validateAppConnectorEventRouteJson, validateAppExecutionVisibility, validateAppFinalizeExecution,
  validateAppGithubCatalogInvalidation, validateAppGithubLinksRecord, validateAppLimit,
  validateAppOauthEventRoute, validateAppRetirement, validateAppVercelEventRoute,
} from "#mbt/content_and_mutations";
import { STRIPE_NATIVE_GRANT_SQL } from "./stripe-account-routing.js";
import { RESOURCE_PAGE_SIZE, resourcePages } from "./resource-pages.js";
import { commandDigest as digest } from "./command-digest.js";

import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import {
  channelCapabilityPredicate,
  requireChannelCapability,
  type ChannelCapabilityGrant,
} from "./channel-capability-policy.js";
import { execQuery, queryOne, queryRequired, queryRows, spaceMemberRole } from "./space-members.js";
import { compact, optIso, optNum, parseJsonCursor } from "./row-codec.js";
import { storedIso } from "./stored-values.js";
import { readScopedCommandReplay, storeScopedCommandReplay, COMMAND_REPLAY_TTL_MS as REPLAY_TTL_MS } from "./command-replay.js";
import { DatabaseCommitUnknownError } from "./errors.js";
import { linkDatabaseFailures } from "./database-failure-evidence.js";
import { singleReadStatements } from "./single-read-statements.js";
import { retryTransactionBeforeCommit } from "./transaction-recovery.js";
import {
  AppControlError,
  appRequestFields,
  SLACK_WORKSPACE_HELD_SQL,
  SLACK_WORKSPACE_OWNED_SQL,
} from "./app-control-shared.js";

const { text, object } = appRequestFields;

/** The user or Agent an App request acts for. */
export function appPrincipal(input: Record<string, unknown>): AppPrincipal {
  return appRequestFields.principal(input.principal,
    () => new AppControlError("forbidden", 403, "principal is invalid"));
}
const reusedCommand = () => new AppControlError("idempotency_mismatch", 409, "command id was reused");


function throwAppGate(res: { ok: boolean; code: string; status: number; message: string; retryable?: boolean }): void {
  if (!res.ok) throw new AppControlError(res.code, res.status, res.message, res.retryable ?? false);
}

function parseAppGate<T>(res: { ok: boolean; json: string; code: string; status: number; message: string; retryable?: boolean }): T {
  throwAppGate(res);
  return unshieldLoneSurrogatesInValue(JSON.parse(res.json) as T);
}

function iso(value: string | Date): string {
  return new Date(value).toISOString();
}

const reqId = (input: { requestId: string }): string => text(input.requestId, "requestId", 200);
const asStringList = (value: unknown): string[] =>
  Array.isArray(value) ? (value as unknown[]).map(String) : [];
const optText = (value: unknown, field: string, max: number): string | null =>
  value === undefined ? null : text(value, field, max);
const parseLimit = (value: unknown, max = 500, message = "limit is invalid"): number => {
  const limit = Number(value);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > max) {
    throw new AppControlError("invalid_app_request", 400, message);
  }
  return limit;
};

function boundedRetirement(input: { requestId: string; appClientId: string; installationId: string; at: string; limit: number },
  kind: "vercel" | "slack", eventScopeId?: string) {
  const appClientId = text(input.appClientId, "appClientId", 256);
  const installationId = text(input.installationId, "installationId", 128);
  const at = iso(input.at);
  throwAppGate(validateAppRetirement(kind, installationId, Number(input.limit), eventScopeId));
  return { requestId: text(input.requestId, "requestId", 200), appClientId, installationId, at };
}

function pageCursor(value: unknown, arity: number): readonly string[] | null {
  return parseAppPageCursor(typeof value === "string" ? value : undefined, arity) ?? null;
}

async function requireSpace(tx: DatabaseTransaction, spaceId: string, userId: string, write: boolean, use = false) {
  const role = await spaceMemberRole(tx, "app_space_role_v1", spaceId, userId);
  if (!checkAppSpaceRole(role ?? undefined, write, use)) {
    throw new AppControlError("space_not_found", 404, "Space not found");
  }
}

async function appChannelCapability(tx: DatabaseTransaction, channelId: string,
  principal: { kind: "user" | "agent"; id: string },
  capability: "app_history_read" | "app_new_work_preflight" | "app_new_work" | "app_terminalize",
): Promise<ChannelCapabilityGrant> {
  return requireChannelCapability(tx, { channelId, principal, capability,
    error: (failure) => new AppControlError(failure.code, failure.status, failure.message) });
}

/** The Channel a Human reads a Space's connections in, or acts with them in (`use`). */
async function connectionChannel(tx: DatabaseTransaction, channelId: string, userId: string, spaceId: string,
  use: boolean | undefined, lock = true): Promise<void> {
  const grant = await appChannelCapability(tx, channelId, { kind: "user", id: userId },
    use ? (lock ? "app_new_work" : "app_new_work_preflight") : "app_history_read");
  if (use && grant.spaceId !== spaceId) throw new AppControlError("channel_not_found", 404, "Channel not found");
}

/** Subscriptions shown per connection; a batch query reads this many connections at once. */
const RELATIONS_PER_CONNECTION = 500;
const CONNECTIONS_PER_RELATION_QUERY = 20;

type Subscription = { id: string; kind: string; source: string; features: unknown; updatedAt: string };

/**
 * A Channel's subscriptions of each connection. One query per batch, not one
 * per connection: queries on a transaction queue behind each other and the
 * client read timeout counts that wait, so a page of connections read one by
 * one timed out on a slow link (XMATRIX-HUB-4S).
 */
async function relationsByConnection(tx: DatabaseTransaction, connectionIds: string[], channelId: string) {
  const byConnection = new Map<string, Subscription[]>();
  for (let start = 0; start < connectionIds.length; start += CONNECTIONS_PER_RELATION_QUERY) {
    const batch = connectionIds.slice(start, start + CONNECTIONS_PER_RELATION_QUERY);
    const rows = await queryRows(tx, "app_connection_relations_v3", `SELECT
      relation_id,connection_id,source_kind,source_ref,features_json,updated_at FROM (SELECT
        relation_id,connection_id,source_kind,source_ref,features_json,updated_at,row_number() OVER (
          PARTITION BY connection_id ORDER BY source_kind,source_ref) AS position
        FROM data.app_source_relations WHERE connection_id=ANY($1::text[]) AND channel_id=$2) ranked
      WHERE position<=$3 ORDER BY connection_id,source_kind,source_ref`,
    [batch, channelId, RELATIONS_PER_CONNECTION], batch.length * RELATIONS_PER_CONNECTION);
    for (const row of rows) {
      const id = String(row.connection_id);
      const list = byConnection.get(id) ?? [];
      list.push({ id: String(row.relation_id), kind: String(row.source_kind), source: String(row.source_ref),
        features: row.features_json, updatedAt: storedIso(row.updated_at) });
      byConnection.set(id, list);
    }
  }
  return byConnection;
}

async function credentialMetaByConnection(tx: DatabaseTransaction, connectionIds: string[]) {
  const rows = await queryRows(tx, "app_connection_credential_fields_v3", `SELECT
    connection_id,field_names_json,updated_at,version FROM data.app_connector_credentials WHERE connection_id=ANY($1::text[])`,
  [connectionIds], connectionIds.length);
  return new Map(rows.map((row) => [String(row.connection_id), {
    fields: asStringList(row.field_names_json),
    updatedAt: optIso(row.updated_at),
    version: optNum(row.version),
  }]));
}

/** Who handed each linked GitHub installation to its Space, as GitHub Connect recorded it. */
async function githubLinksByConnection(tx: DatabaseTransaction, connectionIds: string[]) {
  const byConnection = new Map<string, { installationId: string; githubUserId: number }[]>();
  if (connectionIds.length === 0) return byConnection;
  for await (const page of resourcePages((after: [string, string] | null) => queryRows(tx,
    "app_connection_github_links_v2", `SELECT connection_id,installation_id,github_user_id
      FROM data.app_github_installation_links WHERE connection_id=ANY($1::text[])
        AND ($2::text IS NULL OR (connection_id,installation_id)>($2,$3))
      ORDER BY connection_id,installation_id LIMIT $4`,
    [connectionIds, after?.[0] ?? null, after?.[1] ?? null, RESOURCE_PAGE_SIZE], RESOURCE_PAGE_SIZE),
  (row): [string, string] => [String(row.connection_id), String(row.installation_id)])) {
    for (const row of page) {
      const id = String(row.connection_id);
      byConnection.set(id, [...byConnection.get(id) ?? [],
        { installationId: String(row.installation_id), githubUserId: Number(row.github_user_id) }]);
    }
  }
  return byConnection;
}

type AppConnectionView = {
  id: string; spaceId: string; providerId: string; providerName: string; status: string; authMode: string;
  scopes: string[]; secretRefs: string[]; capabilities: string[]; channelIds: string[]; credentialFields: string[];
  credentialUpdatedAt?: string; credentialVersion?: number; createdBy: string; createdAt: string; updatedAt: string;
  lastCheckedAt?: string; error?: string; metadata?: Record<string, unknown>; version: number;
  githubLinks?: Array<{ installationId: string; githubUserId: number }>;
  channelState?: { channelId: string; enabled: boolean; bound: boolean; subscriptions: Subscription[] };
};

/** Connection rows as the App authority returns them, reading their details in a few queries. */
async function connectionViews(tx: DatabaseTransaction, rows: QueryResultRow[], channelId?: string): Promise<AppConnectionView[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((row) => String(row.connection_id));
  const subscriptions = channelId ? await relationsByConnection(tx, ids, channelId) : new Map<string, Subscription[]>();
  const credentialMeta = await credentialMetaByConnection(tx, ids);
  const nativeStripe = await queryRows(tx, "stripe_connection_fields_v1", `SELECT DISTINCT connection_id
    FROM data.app_stripe_account_grants WHERE connection_id=ANY($1::text[])`, [ids], ids.length);
  const githubLinks = await githubLinksByConnection(tx,
    rows.filter((row) => row.provider_id === "github").map((row) => String(row.connection_id)));
  const normalizedRows = rows.map((row) => ({
    ...row,
    created_at: storedIso(row.created_at),
    updated_at: storedIso(row.updated_at),
    last_checked_at: optIso(row.last_checked_at) ?? null,
  }));
  return unshieldLoneSurrogatesInValue(JSON.parse(projectAppConnectionViewsJson(encodeMbtSentinelJson({
    rows: normalizedRows,
    subscriptions: Object.fromEntries(subscriptions),
    credentialMeta: Object.fromEntries(credentialMeta),
    nativeStripeIds: nativeStripe.map((row) => String(row.connection_id)),
    githubLinks: Object.fromEntries(githubLinks),
    ...(channelId ? { channelId } : {}),
  }))) as AppConnectionView[]);
}

async function connection(tx: DatabaseTransaction, row: QueryResultRow, channelId?: string): Promise<AppConnectionView> {
  return (await connectionViews(tx, [row], channelId))[0]!;
}

/**
 * An App execution row as every App authority returns it. The authorities
 * store its id and times differently, so they pass those in already read.
 */
function visibility(value: unknown): "public" | "private" {
  throwAppGate(validateAppExecutionVisibility(typeof value === "string" ? value : undefined));
  return value as "public" | "private";
}

type AppExecutionView = {
  id: string; spaceId: string; channelId: string; messageId: string; providerId: string; providerName: string;
  actionId?: string; actionLabel?: string; status: string; reason?: string; connectionId?: string;
  resultChannelId?: string; resultSummary?: string; requestedBy: string; requestedByLabel?: string;
  requestedByAgent?: string; requestedByAgentHarness?: string;
  remedy?: { kind: "reconnect" } | { kind: "credential"; field: string };
  retryable?: boolean; resultVisibility?: string; version: number; createdAt: string; updatedAt: string;
};

export function appExecutionView(row: Record<string, unknown>,
  stored: { id: string; createdAt: string; updatedAt: string }): AppExecutionView {
  return unshieldLoneSurrogatesInValue(JSON.parse(
    projectAppExecutionViewJson(encodeMbtSentinelJson(row), stored.id, stored.createdAt, stored.updatedAt),
  ) as AppExecutionView);
}

function execution(row: QueryResultRow) {
  return appExecutionView(row, { id: String(row.execution_id), createdAt: storedIso(row.created_at),
    updatedAt: storedIso(row.updated_at) });
}

type AppRelationView = {
  id: string; connectionId: string; spaceId: string; channelId: string; kind: string; source: string;
  features: unknown; version: number; createdBy: string; createdAt: string; updatedAt: string;
};

function relation(row: QueryResultRow): AppRelationView {
  return unshieldLoneSurrogatesInValue(JSON.parse(projectAppRelationJson(
    encodeMbtSentinelJson(row), iso(row.created_at as string | Date), iso(row.updated_at as string | Date),
  )) as AppRelationView);
}

export interface AppProviderPolicy {
  id: string; name: string; authMode: "oauth" | "api-token";
  scopes: string[]; secretRefs: string[];
  capabilities: Array<{ id: string; scopes: string[] }>;
  metadataFields: string[];
}

export interface PostgresGitHubSubscriptionRoute {
  relationId: string;
  installationId: string;
  sourceRef: string;
  /** `repository` for a repository subscription, `issue` for one issue or
   * pull request, `workflow_run` for one GitHub Actions workflow run. */
  sourceKind: GitHubSourceKind;
  /** When the Channel subscribed; an issue subscription older than its issue named another one. */
  createdAt: string;
  spaceId: string;
  channelId: string;
  connectionId: string;
  authorityRootUserId: string;
  /** The relation's stored features: its kinds of event and any `except:<login>` entries. */
  features: string[];
}

type AppPrincipal = { kind: "user" | "agent"; id: string };

/** What a GitHub source relation follows. */
export type GitHubSourceKind = "repository" | "issue" | "workflow_run";

function githubSourceKind(value: unknown): GitHubSourceKind {
  return normalizeGithubSourceKind(typeof value === "string" ? value : undefined) as GitHubSourceKind;
}

/** A route read's source and bound, shared by every ingress that resolves subscriptions. */
function routeRead(input: { sourceRef: string; limit: number }): { sourceRef: string; limit: number } {
  const sourceRef = text(input.sourceRef, "sourceRef", 300).toLowerCase();
  const limit = Number(input.limit);
  throwAppGate(validateAppLimit(limit, 1_001));
  return { sourceRef, limit };
}

/**
 * Whether subscription `r` of connection `c` in Channel `channel` delivers now:
 * the connection is configured, the Space is not being deleted, and whoever
 * subscribed may still post in the Channel, since every delivery is appended
 * as them. Each ingress reads its routes through this one test, so a route it
 * returns needs no second check, and a lapsed subscriber's route is skipped
 * rather than failing the append for every other Channel.
 */
// A subscription delivers while its creator may still subscribe there now: one
// made before they lost that (a member turned participant) stays, but is silent.
const LIVE_SOURCE_RELATION_SQL = `c.status='configured'
          AND NOT EXISTS (SELECT 1 FROM data.space_deletions d WHERE d.space_id=r.space_id)
          AND ${channelCapabilityPredicate({ capability: "app_new_work", channelAlias: "channel",
            principalKindSql: "'user'", principalIdSql: "r.created_by" })}`;

const CONFIGURED_OAUTH_INSTALLATION_FROM_SQL = `FROM data.app_connector_oauth_installations i
        JOIN data.app_connector_connections c ON c.connection_id=i.connection_id AND c.space_id=i.space_id
          AND c.provider_id=i.provider_id AND c.status='configured'
        JOIN data.app_connector_credentials k ON k.connection_id=i.connection_id AND k.space_id=i.space_id
          AND k.version=i.credential_version`;

async function disconnectOAuthConnections(
  tx: DatabaseTransaction,
  ids: string[],
  at: string,
  names: { state: string; binding: string },
  onlyConnected = false,
): Promise<void> {
  await execQuery(tx, names.state, `UPDATE data.app_connector_connections
    SET status='disconnected',version=version+1,updated_at=$2 WHERE connection_id=ANY($1::text[])${
    onlyConnected ? " AND status<>'disconnected'" : ""}`, [ids, at]);
  await execQuery(tx, names.binding,
    "DELETE FROM data.app_connector_oauth_installations WHERE connection_id=ANY($1::text[])", [ids]);
}

/** A connection `c` linked to GitHub App installation `$1`, by its one id or its list. */
const GITHUB_INSTALLATION_LINKED_SQL = `(c.metadata_json->>'installationId'=$1 OR EXISTS (
            SELECT 1 FROM jsonb_array_elements_text(CASE
              WHEN jsonb_typeof(c.metadata_json->'installationIds')='array'
              THEN c.metadata_json->'installationIds' ELSE '[]'::jsonb END) AS linked(value)
            WHERE linked.value=$1))`;

function githubInstallationIds(row: QueryResultRow | undefined): string[] {
  return extractGithubInstallationIdsJson(encodeMbtSentinelJson(row?.metadata_json ?? null));
}

/**
 * The GitHub App installations whose subscriptions a write may have widened:
 * every installation the connection was or now is linked to. The Hub tells
 * each one's subscription index to read again before it answers.
 */
function githubInstallationsTouched(providerId: string, ...rows: (QueryResultRow | undefined)[]):
  { githubInstallations?: string[] } {
  const ids = collectGithubInstallationsTouched(
    providerId,
    rows.map((row) => encodeMbtSentinelJson(row?.metadata_json ?? null)),
  );
  return ids.length ? { githubInstallations: ids } : {};
}

export class PostgresAppRepository {
  constructor(private readonly database: AuthorityDatabase) {
    if (database.cacheMode !== "disabled") throw new AppControlError(
      "cached_authority_forbidden", 500, "App authority requires uncached PostgreSQL",
    );
  }

  /**
   * Lock-free multi-statement reads share one request-local session and keep
   * READ COMMITTED's per-statement snapshots without enclosing BEGIN/COMMIT,
   * so an origin disconnect never surfaces as DatabaseCommitUnknownError and
   * each SELECT keeps the client's bounded single-retry recovery.
   */
  private async read<T>(context: { requestId: string; operation: string },
    callback: (tx: DatabaseTransaction) => Promise<T>): Promise<T> {
    const session = typeof this.database.openSession === "function" ? this.database.openSession() : undefined;
    try {
      return await callback(singleReadStatements(session ?? this.database, context));
    } finally {
      await session?.close();
    }
  }

  /** `use` lists them for acting with, in the Space or its Channel, which needs a member, not a reader. */
  async listConnections(input: { requestId: string; spaceId: string; actorUserId: string;
    channelId?: string; use?: boolean; cursor?: string | null; limit: number }) {
    const requestId = reqId(input);
    const spaceId = text(input.spaceId, "spaceId", 300);
    const actorUserId = text(input.actorUserId, "actorUserId", 300);
    const after = pageCursor(input.cursor, 2);
    const limit = Number(input.limit);
    throwAppGate(validateAppLimit(limit, 500));
    return this.read({ requestId, operation: "app.connections.list" }, async (tx) => {
      await requireSpace(tx, spaceId, actorUserId, false, input.use);
      if (input.channelId) await connectionChannel(tx, input.channelId, actorUserId, spaceId, input.use, false);
      const rows = await queryRows(tx, "app_connections_list_v1", `SELECT *
        FROM data.app_connector_connections WHERE space_id=$1
          AND ($2::text IS NULL OR (provider_id,connection_id)>($2,$3))
        ORDER BY provider_id,connection_id LIMIT $4`,
      [spaceId, after?.[0] ?? null, after?.[1] ?? null, limit + 1], limit + 1);
      const page = rows.slice(0, limit);
      return { connections: await connectionViews(tx, page, input.channelId),
        cursor: rows.length > limit && page.at(-1) ? JSON.stringify([
          String(page.at(-1)!.provider_id), String(page.at(-1)!.connection_id)]) : null };
    });
  }

  async getConnection(input: { requestId: string; connectionId: string; actorUserId: string;
    channelId?: string; use?: boolean; allowMissing?: boolean }) {
    const requestId = reqId(input);
    const connectionId = text(input.connectionId, "connectionId", 300);
    const actorUserId = text(input.actorUserId, "actorUserId", 300);
    return this.read({ requestId, operation: "app.connection.get" }, async (tx) => {
      const row = await queryOne(tx, "app_connection_get_v1",
        "SELECT * FROM data.app_connector_connections WHERE connection_id=$1 LIMIT 1", [connectionId]);
      if (!row) {
        if (input.allowMissing) return { connection: null };
        throw new AppControlError("app_connection_not_found", 404, "App connection not found");
      }
      await requireSpace(tx, String(row.space_id), actorUserId, false, input.use);
      if (input.channelId) await connectionChannel(tx, input.channelId, actorUserId, String(row.space_id), input.use, false);
      return { connection: await connection(tx, row, input.channelId) };
    });
  }

  /** A signature-verified GitHub event invalidates selection caches, never grants
   * access. The connection version fences old edge-cache writes in every region. */
  async invalidateGitHubRepositoryCatalog(input: { requestId: string; installationId: string; limit: number }) {
    const requestId = reqId(input);
    const installationId = text(input.installationId, "installationId", 20);
    const limit = Number(input.limit);
    throwAppGate(validateAppGithubCatalogInvalidation(installationId, limit));
    // Only the database cache fence is replayed. Client notification stays
    // outside, and a lost COMMIT still fails for webhook redelivery.
    return retryTransactionBeforeCommit(this.database, { requestId, operation: "app.github-catalog.invalidate" }, async tx => {
      const rows = await queryRows(tx, "app_github_catalog_connections_v1", `SELECT
        c.connection_id,c.space_id FROM data.app_connector_connections c
        WHERE c.provider_id='github' AND c.status='configured' AND ${GITHUB_INSTALLATION_LINKED_SQL}
        ORDER BY c.connection_id LIMIT $2 FOR UPDATE`, [installationId, limit + 1], limit + 1);
      if (rows.length > limit) throw new AppControlError("app_catalog_limit", 503,
        "GitHub catalog invalidation exceeds its bound", true);
      if (rows.length) await execQuery(tx, "app_github_catalog_invalidate_v1", `UPDATE
        data.app_connector_connections SET version=version+1 WHERE connection_id=ANY($1::text[])`,
      [rows.map(row => String(row.connection_id))]);
      return rows.map(row => String(row.space_id));
    });
  }

  /**
   * Record who handed these GitHub installations to the Space: the GitHub user
   * the Hub's own Connect completion read from `/user` after confirming they
   * administer each one. Only installations the connection links now are
   * recorded, and records of ones it no longer links are dropped. Connection
   * metadata, which Space admins edit, never supplies a record.
   */
  async recordGitHubInstallationLinks(input: { requestId: string; spaceId: string; actorUserId: string;
    githubUserId: number; installationIds: string[]; at: string }) {
    const requestId = reqId(input);
    const spaceId = text(input.spaceId, "spaceId", 300);
    const actorUserId = text(input.actorUserId, "actorUserId", 300);
    const at = iso(input.at);
    const requestedIds = parseAppGate<string[]>(validateAppGithubLinksRecord(
      Number(input.githubUserId), encodeMbtSentinelJson(input.installationIds),
    ));
    const connectionId = `${spaceId}:github`;
    return this.database.transaction({ requestId, operation: "app.github-links.record" }, async (tx) => {
      await requireSpace(tx, spaceId, actorUserId, true);
      const current = await queryOne(tx, "app_github_links_connection_v1", `SELECT metadata_json
        FROM data.app_connector_connections WHERE connection_id=$1 AND space_id=$2 FOR UPDATE`,
      [connectionId, spaceId]);
      if (!current) return { recorded: [] as string[] };
      const linked = githubInstallationIds(current);
      const recorded = requestedIds.filter((id) => linked.includes(id));
      await execQuery(tx, "app_github_links_prune_v1", `DELETE FROM data.app_github_installation_links
        WHERE connection_id=$1 AND NOT (installation_id=ANY($2::text[]))`, [connectionId, linked]);
      if (recorded.length > 0) {
        await execQuery(tx, "app_github_links_record_v1", `INSERT INTO
          data.app_github_installation_links (connection_id,space_id,installation_id,github_user_id,linked_by,linked_at)
          SELECT $1,$2,installation_id,$4,$5,$6 FROM unnest($3::text[]) AS installation_id
          ON CONFLICT (connection_id,installation_id) DO UPDATE SET github_user_id=EXCLUDED.github_user_id,
            linked_by=EXCLUDED.linked_by,linked_at=EXCLUDED.linked_at`,
        [connectionId, spaceId, recorded, input.githubUserId, actorUserId, at]);
        // Confirmation is also an explicit request for fresh provider evidence,
        // even when the linking user and installation ids stayed the same.
        await execQuery(tx, "app_github_links_catalog_invalidate_v1",
          "UPDATE data.app_connector_connections SET version=version+1 WHERE connection_id=$1", [connectionId]);
      }
      return { recorded };
    });
  }

  async listExecutions(input: { requestId: string; spaceId: string; actorUserId: string;
    cursor?: string | null; limit: number; providerIds?: readonly string[] }) {
    const after = parseJsonCursor(input.cursor, 2);
    const providerIds = input.providerIds?.length
      ? [...new Set(input.providerIds.map((id) => text(id, "providerId", 120)))] : null;
    return this.read({ requestId: reqId(input), operation: "app.executions.list" }, async (tx) => {
      const spaceId = text(input.spaceId, "spaceId", 300);
      const actorUserId = text(input.actorUserId, "actorUserId", 300);
      await requireSpace(tx, spaceId, actorUserId, false);
      const limit = parseLimit(input.limit);
      const channelPredicate = channelCapabilityPredicate({
        capability: "app_history_read", channelAlias: "c", principalKindSql: "'user'", principalIdSql: "$5::text",
      });
      const rows = await queryRows(tx, "app_executions_list_v3", `SELECT e.*
        FROM data.app_connector_executions e
        JOIN data.channels c ON c.space_id=e.space_id AND c.channel_id=e.channel_id
        WHERE e.space_id=$1 AND (${channelPredicate})
          AND ($6::text[] IS NULL OR e.provider_id = ANY($6::text[]))
          AND ($2::timestamptz IS NULL OR (e.created_at,e.execution_id)<($2,$3))
        ORDER BY e.created_at DESC,e.execution_id DESC LIMIT $4`,
      [spaceId, after?.[0] ?? null, after?.[1] ?? null, limit + 1, actorUserId, providerIds], limit + 1);
      const page = rows.slice(0, limit);
      return { executions: page.map(execution), cursor: rows.length > limit && page.at(-1)
        ? JSON.stringify([storedIso(page.at(-1)!.created_at), String(page.at(-1)!.execution_id)]) : null };
    });
  }

  /** What a read needs to run again: its command, visibility, Channel and requester. Space members only. */
  async executionRetry(input: { requestId: string; spaceId: string; executionId: string; actorUserId: string }) {
    return this.read({ requestId: reqId(input), operation: "app.executions.retry" }, async (tx) => {
      const spaceId = text(input.spaceId, "spaceId", 300);
      const actorUserId = text(input.actorUserId, "actorUserId", 300);
      // Running a read is using the Space's apps, which a participant or viewer may not.
      await requireSpace(tx, spaceId, actorUserId, false, true);
      const row = await queryRequired(tx, "app_execution_retry_v1", `SELECT
        channel_id,requested_by,retry_command,result_visibility FROM data.app_connector_executions
        WHERE space_id=$1 AND execution_id=$2 LIMIT 1`,
      [spaceId, text(input.executionId, "executionId", 300)],
      () => new AppControlError("execution_not_found", 404, "App execution not found"));
      await appChannelCapability(tx, String(row.channel_id), { kind: "user", id: actorUserId }, "app_history_read");
      return compact({ channelId: String(row.channel_id), requestedBy: String(row.requested_by),
        command: row.retry_command && row.result_visibility ? String(row.retry_command) : undefined,
        visibility: row.retry_command && row.result_visibility
          ? (row.result_visibility === "private" ? "private" as const : "public" as const) : undefined });
    });
  }

  async listRelations(input: { requestId: string; channelId: string; principal: AppPrincipal;
    cursor?: string | null; limit: number }) {
    const after = parseJsonCursor(input.cursor, 4);
    return this.read({ requestId: reqId(input), operation: "app.relations.list" }, async (tx) => {
      await appChannelCapability(tx, text(input.channelId, "channelId", 300), input.principal, "app_history_read");
      const limit = parseLimit(input.limit);
      const rows = await queryRows(tx, "app_relations_list_v1", `SELECT *
        FROM data.app_source_relations WHERE channel_id=$1 AND ($2::text IS NULL OR
          (connection_id,source_kind,source_ref,relation_id)>($2,$3,$4,$5))
        ORDER BY connection_id,source_kind,source_ref,relation_id LIMIT $6`,
      [input.channelId, after?.[0] ?? null, after?.[1] ?? null, after?.[2] ?? null, after?.[3] ?? null, limit + 1], limit + 1);
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      return { relations: page.map(relation), cursor: rows.length > limit && last ? JSON.stringify([
        last.connection_id, last.source_kind, last.source_ref, last.relation_id]) : null };
    });
  }

  /** The Channels subscribed to `feature` of any of an event's sources: its
   * repository and the issue or pull request it is about. An event no
   * subscription takes (most of a busy repository's CI traffic) finds none
   * here instead of being read out connection by connection. */
  async githubSubscriptionRoutes(input: {
    requestId: string; installationId: string; sourceRefs: string[]; feature: string; limit: number;
  }): Promise<PostgresGitHubSubscriptionRoute[]> {
    const installationId = text(input.installationId, "installationId", 100);
    const feature = text(input.feature, "feature", 40);
    if (!Array.isArray(input.sourceRefs) || input.sourceRefs.length < 1 || input.sourceRefs.length > 20) {
      throw new AppControlError("invalid_app_request", 400, "sourceRefs is invalid");
    }
    const sourceRefs = input.sourceRefs.map((sourceRef) => routeRead({ sourceRef, limit: input.limit }).sourceRef);
    const { limit } = routeRead({ sourceRef: sourceRefs[0]!, limit: input.limit });
    return this.database.transaction({ requestId: reqId(input),
      operation: "app.github-subscription-routes", statement: "single_read" }, async (tx) => {
      const rows = await tx.query<QueryResultRow>({ name: "app_github_subscription_routes_v10", text: `SELECT
        r.relation_id,r.space_id,r.channel_id,r.connection_id,r.created_by,r.created_at,r.source_kind,lower(r.source_ref) AS source_ref,
        r.features_json
        FROM data.app_source_relations r JOIN data.app_connector_connections c
          ON c.connection_id=r.connection_id AND c.space_id=r.space_id
        JOIN data.channels channel ON channel.channel_id=r.channel_id AND channel.space_id=r.space_id
        WHERE c.provider_id='github' AND ${LIVE_SOURCE_RELATION_SQL}
          AND r.source_kind IN ('repository','issue','workflow_run') AND lower(r.source_ref)=ANY($2::text[])
          AND jsonb_typeof(r.features_json)='array' AND r.features_json ? $4
          AND ${GITHUB_INSTALLATION_LINKED_SQL}
        ORDER BY r.channel_id,r.space_id,r.connection_id,r.source_kind,lower(r.source_ref) LIMIT $3`,
      values: [installationId, sourceRefs, limit, feature], maxRows: limit });
      const normalized = rows.map((row) => ({ ...row, created_at: iso(row.created_at as string | Date) }));
      return unshieldLoneSurrogatesInValue(JSON.parse(
        projectAppGithubSubscriptionRoutesJson(encodeMbtSentinelJson(normalized), installationId),
      ) as PostgresGitHubSubscriptionRoute[]);
    });
  }

  /**
   * Every source a relation of a GitHub connection linked to this installation
   * subscribes to, with each feature: a superset of the routes, since it
   * ignores the connection's status and the subscriber's current access,
   * which only ever take routes away. A source missing here has no route.
   */
  async githubSubscribedSources(input: { requestId: string; installationId: string; limit: number }):
    Promise<Array<{ sourceKind: GitHubSourceKind; sourceRef: string; feature: string }>> {
    const installationId = text(input.installationId, "installationId", 100);
    const limit = Number(input.limit);
    throwAppGate(validateAppLimit(limit, 10_000));
    return this.database.transaction({ requestId: text(input.requestId, "requestId", 200),
      operation: "app.github-subscribed-sources", statement: "single_read" }, async (tx) => {
      const rows = await queryRows(tx, "app_github_subscribed_sources_v2", `SELECT
        DISTINCT r.source_kind,lower(r.source_ref) AS source_ref,feature.value AS feature
        FROM data.app_source_relations r JOIN data.app_connector_connections c
          ON c.connection_id=r.connection_id AND c.space_id=r.space_id
        CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(r.features_json)='array'
          THEN r.features_json ELSE '[]'::jsonb END) AS feature(value)
        WHERE c.provider_id='github' AND r.source_kind IN ('repository','issue','workflow_run')
          AND ${GITHUB_INSTALLATION_LINKED_SQL}
        LIMIT $2`, [installationId, limit], limit);
      return rows.map((row) => ({ sourceKind: githubSourceKind(row.source_kind),
        sourceRef: String(row.source_ref), feature: String(row.feature) }));
    });
  }

  /** The Hub has authenticated the application's signature and workspace id.
   * Only current OAuth grants from that application may receive its events. */
  async oauthEventConnections(input: { requestId: string; providerId: string; appClientId: string;
    installationId: string; limit: number; /** Slack's own time for the event; a Slack event without one routes nowhere. */ eventAt?: string }) {
    const providerId = text(input.providerId, "providerId", 80);
    const appClientId = text(input.appClientId, "appClientId", 256);
    const installationId = text(input.installationId, "installationId", 128);
    const limit = Number(input.limit);
    throwAppGate(validateAppOauthEventRoute(providerId, limit));
    return this.database.transaction({ requestId: text(input.requestId, "requestId", 200),
      operation: "app.oauth-event-connections", statement: "single_read" }, async (tx) => {
      const rows = await queryRows(tx, "app_oauth_event_connections_v3", `SELECT
        i.connection_id,i.space_id,i.credential_version,i.grant_generation,c.status,
        (i.provider_id<>'slack' OR ${SLACK_WORKSPACE_OWNED_SQL("i", "$5::timestamptz")}) AS owned
        FROM data.app_connector_oauth_installations i
        JOIN data.app_connector_connections c ON ${SLACK_WORKSPACE_HELD_SQL("i", "c", "k")}
        WHERE i.provider_id=$1 AND i.app_client_id=$2 AND i.installation_id=$3
          AND NOT EXISTS (SELECT 1 FROM data.space_deletions d WHERE d.space_id=i.space_id)
        ORDER BY i.connection_id LIMIT $4`,
      [providerId, appClientId, installationId, limit + 1, input.eventAt === undefined ? null : storedIso(input.eventAt)],
      limit + 1);
      if (rows.length > limit) throw new AppControlError("too_many_installations", 503,
        "OAuth installation routing exceeds its bound", true);
      // A Slack workspace speaks for the one Space that claims it
      // (claimSlackWorkspace), and only for what Slack dates from that claim on:
      // another Space's binding, however current, and an event from before an
      // uninstall get nothing. Only a configured connection is delivered to.
      return unshieldLoneSurrogatesInValue(JSON.parse(
        projectAppOauthEventConnectionsJson(encodeMbtSentinelJson(rows)),
      ) as Array<{ connectionId: string; spaceId: string; credentialVersion: number; grantGeneration: string | null }>);
    });
  }

  /** An authenticated Vercel scope may have several independently restricted installations. */
  async vercelEventConnections(input: { requestId: string; appClientId: string; eventScopeId: string; limit: number }) {
    const appClientId = text(input.appClientId, "appClientId", 256);
    const scope = text(input.eventScopeId, "eventScopeId", 128);
    const limit = Number(input.limit);
    throwAppGate(validateAppVercelEventRoute(scope, limit));
    return this.database.transaction({ requestId: text(input.requestId, "requestId", 200),
      operation: "app.vercel-event-connections", statement: "single_read" }, async (tx) => {
      const rows = await queryRows(tx, "app_vercel_event_connections_v1", `SELECT
        i.connection_id,i.space_id,i.installation_id,i.credential_version
        ${CONFIGURED_OAUTH_INSTALLATION_FROM_SQL}
        WHERE i.provider_id='vercel' AND i.app_client_id=$1 AND i.event_scope_id=$2
          AND NOT EXISTS (SELECT 1 FROM data.space_deletions d WHERE d.space_id=i.space_id)
        ORDER BY i.connection_id LIMIT $3`, [appClientId, scope, limit + 1], limit + 1);
      if (rows.length > limit) throw new AppControlError("too_many_installations", 503,
        "Vercel installation routing exceeds its bound", true);
      return rows.map(row => ({ connectionId: String(row.connection_id), spaceId: String(row.space_id),
        installationId: String(row.installation_id), credentialVersion: Number(row.credential_version) }));
    });
  }

  /** Only a verified app removal/transfer delivery retires this exact current installation. */
  async retireVercelInstallation(input: { requestId: string; appClientId: string; installationId: string;
    eventScopeId: string; at: string; limit: number }): Promise<number> {
    const scope = text(input.eventScopeId, "eventScopeId", 128);
    const { requestId, appClientId, installationId, at } = boundedRetirement(input, "vercel", scope);
    return this.database.transaction({ requestId, operation: "app.vercel-installation-retire" }, async tx => {
      const rows = await queryRows(tx, "app_vercel_retirement_lock_v1", `SELECT i.connection_id
        ${CONFIGURED_OAUTH_INSTALLATION_FROM_SQL}
        WHERE i.provider_id='vercel' AND i.app_client_id=$1 AND i.installation_id=$2 AND i.event_scope_id=$3
          AND NOT EXISTS (SELECT 1 FROM data.space_deletions d WHERE d.space_id=i.space_id)
        ORDER BY i.connection_id LIMIT $4 FOR UPDATE OF c,k,i`,
      [appClientId, installationId, scope, input.limit + 1], input.limit + 1);
      if (rows.length > input.limit) throw new AppControlError("too_many_installations", 503,
        "Vercel retirement exceeds its bound", true);
      if (!rows.length) return 0;
      // Retain encrypted credential evidence (including manually supplied fields)
      // until the administrator reconnects. Disconnected grants cannot execute.
      await disconnectOAuthConnections(tx, rows.map(row => String(row.connection_id)), at,
        { state: "app_vercel_retirement_state_v1", binding: "app_vercel_retirement_binding_v1" });
      return rows.length;
    });
  }

  /**
   * Only a verified Slack delivery that the app was uninstalled from the
   * workspace, or that its bot token was revoked, retires that workspace's
   * bindings made before Slack's event: they disconnect, keeping encrypted
   * credentials until an administrator reconnects, and the workspace may then
   * be connected again. A Connect after the event is a newer grant, untouched
   * by a delayed or replayed delivery of it.
   */
  async retireSlackWorkspace(input: { requestId: string; appClientId: string; installationId: string; at: string;
    eventAt: string; limit: number; uninstalled: boolean }): Promise<number> {
    const eventAt = storedIso(input.eventAt);
    const { requestId, appClientId, installationId, at } = boundedRetirement(input, "slack");
    return this.database.transaction({ requestId, operation: "app.slack-workspace-retire" }, async tx => {
      await queryOne(tx, "slack_workspace_lock_v1",
        "SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`slack:${appClientId}:${installationId}`]);
      // Only an uninstall takes the bot out of the workspace's channels, so only
      // it frees the workspace for another Space (claimSlackWorkspace); a
      // revoked token disconnects its bindings and keeps the claim.
      if (input.uninstalled) {
        await execQuery(tx, "app_slack_claim_release_v1", `DELETE FROM data.app_slack_workspace_claims
          WHERE app_client_id=$1 AND installation_id=$2 AND claimed_at<$3`, [appClientId, installationId, eventAt]);
      }
      const rows = await queryRows(tx, "app_slack_retirement_lock_v1", `SELECT i.connection_id
        FROM data.app_connector_oauth_installations i
        JOIN data.app_connector_connections c ON c.connection_id=i.connection_id AND c.space_id=i.space_id
          AND c.provider_id=i.provider_id
        WHERE i.provider_id='slack' AND i.app_client_id=$1 AND i.installation_id=$2 AND i.updated_at<$4
        ORDER BY i.connection_id LIMIT $3 FOR UPDATE OF c,i`,
      [appClientId, installationId, input.limit + 1, eventAt], input.limit + 1);
      if (rows.length > input.limit) throw new AppControlError("too_many_installations", 503,
        "Slack retirement exceeds its bound", true);
      if (!rows.length) return 0;
      await disconnectOAuthConnections(tx, rows.map(row => String(row.connection_id)), at,
        { state: "app_slack_retirement_state_v1", binding: "app_slack_retirement_binding_v1" }, true);
      return rows.length;
    });
  }

  /** The workspace supplies its own event source. No credentials, installation
   * or admin configuration are created by a subscription. */
  async ensureSpaceConnection(input: { requestId: string; spaceId: string; channelId: string; actorUserId: string }) {
    const { spaceId, channelId, actorUserId } = input;
    const connectionId = `${spaceId}:${SPACE_CONNECTOR.id}`;
    return this.database.transaction({ requestId: input.requestId, operation: "app.space-connection" }, async tx => {
      await connectionChannel(tx, channelId, actorUserId, spaceId, true);
      await execQuery(tx, "app_space_connection_v1", `INSERT INTO data.app_connector_connections
        (connection_id,space_id,provider_id,provider_name,status,auth_mode,scopes_json,secret_refs_json,
         capabilities_json,channel_ids_json,created_by,search_rank_sequence,version,created_at,updated_at)
        VALUES ($1,$2,$3,$4,'configured',$5,'[]','[]','[]','[]',$6,$7,1,now(),now())
        ON CONFLICT (connection_id) DO NOTHING`,
      [connectionId, spaceId, SPACE_CONNECTOR.id, SPACE_CONNECTOR.name,
        SPACE_CONNECTOR.auth.type, actorUserId, `builtin:${connectionId}`]);
      return connectionId;
    });
  }

  /** Subscription authority, read only after authenticating the provider delivery. */
  async connectorEventRoutes(input: { requestId: string; connectionId: string; sourceRef: string;
    /** For Channel-originated events, require a current open source in this
     * Space and suppress loops even when the source falls beyond the route limit. */
    originChannelId?: string;
    limit: number; oauthBinding?: { providerId: string; appClientId: string; installationId: string; credentialVersion?: number; grantGeneration?: string;
      /** Slack's own time for the event, fenced to the workspace's current claim. */ eventAt?: string };
    googleChatBinding?: { appIdentity: string; chatSpace: string; grantGeneration: string };
    feishuBinding?: { appIdentity: string; chatSpace: string; grantGeneration: string };
    teamsBinding?: { appIdentity: string; chatSpace: string; grantGeneration: string };
    telegramBinding?: { appIdentity: string; chatSpace: string; grantGeneration: string };
    wecomBinding?: { appIdentity: string; companyDigest: string; grantGeneration: string } }) {
    const connectionId = text(input.connectionId, "connectionId", 300);
    const { sourceRef, limit } = routeRead(input);
    const binding = input.oauthBinding;
    const chat = input.teamsBinding ?? input.googleChatBinding ?? input.feishuBinding ?? input.telegramBinding;
    const wecom = input.wecomBinding;
    const routePlan = validateAppConnectorEventRouteJson(connectionId, encodeMbtSentinelJson({
      oauthBinding: binding, googleChatBinding: input.googleChatBinding, feishuBinding: input.feishuBinding,
      teamsBinding: input.teamsBinding, telegramBinding: input.telegramBinding, wecomBinding: wecom,
    }));
    throwAppGate(routePlan);
    const { room_provider: roomProvider, bounded } = routePlan;
    const roomBindingSql = (provider: string, extraJoin = "", extraWhere = "") =>
      `($12='${provider}' AND EXISTS (SELECT 1 FROM data.app_${provider}_room_bindings g${extraJoin}
        WHERE g.connection_id=c.connection_id AND g.space_id=c.space_id AND c.provider_id='${provider}'
          AND g.active AND g.app_identity=$9 AND g.chat_space=$10 AND g.grant_generation=$11::uuid
          AND g.connection_generation=c.search_rank_sequence${extraWhere}
          AND NOT EXISTS (SELECT 1 FROM data.app_connector_credentials v WHERE v.connection_id=c.connection_id)))`;
    return this.database.transaction({ requestId: reqId(input),
      operation: "app.connector-event-routes", statement: "single_read" }, async (tx) => {
      const maxRows = bounded ? limit + 1 : limit;
      const rows = await tx.query<QueryResultRow>({ name: "app_connector_event_routes_v14", text: `SELECT
        r.space_id,r.channel_id,r.created_by,r.features_json,
        (SELECT s.metadata_json FROM data.spaces s WHERE s.space_id=r.space_id) AS space_metadata_json
        FROM data.app_source_relations r JOIN data.app_connector_connections c
          ON c.connection_id=r.connection_id AND c.space_id=r.space_id
        JOIN data.channels channel ON channel.channel_id=r.channel_id AND channel.space_id=r.space_id
        WHERE r.connection_id=$1 AND ${LIVE_SOURCE_RELATION_SQL} AND r.source_kind='repository'
          AND lower(r.source_ref)=$2
          AND ($17::text IS NULL OR (EXISTS (SELECT 1 FROM data.channels origin
            WHERE origin.channel_id=$17 AND origin.space_id=r.space_id AND origin.mode='open')
            AND NOT EXISTS (SELECT 1 FROM data.app_source_relations back
              WHERE back.connection_id=$1 AND back.channel_id=$17 AND back.source_kind='repository'
                AND lower(back.source_ref)=$2)))
          AND ($4::text IS NULL OR ($4='stripe' AND EXISTS (SELECT 1 FROM data.app_stripe_account_grants a
            WHERE ${STRIPE_NATIVE_GRANT_SQL} AND a.app_client_id=$5 AND a.account_id=$6 AND a.grant_generation=$8::uuid))
            OR ($4<>'stripe' AND EXISTS (SELECT 1 FROM data.app_connector_oauth_installations i
            JOIN data.app_connector_credentials k ON k.connection_id=i.connection_id AND k.space_id=i.space_id
              AND k.version=i.credential_version
            WHERE i.connection_id=c.connection_id AND i.space_id=c.space_id AND i.provider_id=c.provider_id
              AND i.provider_id=$4 AND i.app_client_id=$5 AND i.installation_id=$6
              AND ($7::bigint IS NULL OR i.credential_version=$7)
              AND ($8::uuid IS NULL OR i.grant_generation=$8::uuid)
              AND (i.provider_id<>'slack' OR ${SLACK_WORKSPACE_OWNED_SQL("i", "$16::timestamptz")}))))
          AND ($9::text IS NULL OR ${roomBindingSql("googlechat")}
            OR ${roomBindingSql("feishu",
              " JOIN data.app_feishu_tenant_lifecycle t ON t.app_identity=g.app_identity AND t.tenant_key=split_part(g.chat_space,'/',1)",
              " AND t.active AND g.confirmed_at>COALESCE(t.retired_at,'-infinity'::timestamptz)")}
            OR ${roomBindingSql("teams")}
            OR ${roomBindingSql("telegram")})
          AND ($13::text IS NULL OR EXISTS (SELECT 1 FROM data.app_wecom_installations g
            WHERE g.connection_id=c.connection_id AND g.space_id=c.space_id AND c.provider_id='wecom'
              AND g.app_identity=$13 AND g.company_digest=$14 AND g.grant_generation=$15::uuid
              AND g.connection_generation=c.search_rank_sequence
              AND NOT EXISTS (SELECT 1 FROM data.app_connector_credentials k WHERE k.connection_id=g.connection_id)
              AND NOT EXISTS (SELECT 1 FROM data.app_wecom_company_lifecycle l WHERE l.app_identity=g.app_identity
                AND l.company_digest=g.company_digest AND l.changed_at>=g.started_at)))
        ORDER BY r.channel_id LIMIT $3`, values: [connectionId, sourceRef, maxRows, binding?.providerId ?? null,
          binding?.appClientId ?? null, binding?.installationId ?? null, binding?.credentialVersion ?? null,
          binding?.grantGeneration ?? null, chat?.appIdentity ?? null, chat?.chatSpace ?? null,
          chat?.grantGeneration ?? null, roomProvider, wecom?.appIdentity ?? null, wecom?.companyDigest ?? null,
          wecom?.grantGeneration ?? null, binding?.eventAt === undefined ? null : storedIso(binding.eventAt),
          input.originChannelId ?? null], maxRows });
      if (bounded && rows.length > limit) throw new AppControlError("too_many_routes", 503,
        chat ? "Google Chat event routing exceeds its bound" : "Sentry event routing exceeds its bound", true);
      return unshieldLoneSurrogatesInValue(JSON.parse(
        projectAppConnectorEventRoutesJson(encodeMbtSentinelJson(rows)),
      ) as Array<{ spaceId: string; channelId: string; authorityRootUserId: string; spaceMetadata: Record<string, unknown>; features: string[] }>);
    });
  }

  /** Bounded list of active Space live-source subscriptions on this shard for minute-pass wake flushing. */
  async listSpaceFeedRoutes(input: {
    requestId: string; sourceRefs: readonly string[]; limit: number;
  }): Promise<Array<{ spaceId: string; channelId: string; sourceRef: string; authorityRootUserId: string; features: string[] }>> {
    const { refs: sourceRefs, limit } = normalizeAppSpaceFeedRefs([...input.sourceRefs], Number(input.limit));
    if (sourceRefs.length === 0) return [];
    return this.database.transaction({ requestId: text(input.requestId, "requestId", 200),
      operation: "app.space-feed-routes", statement: "single_read" }, async (tx) => {
      const rows = await queryRows(tx, "app_space_feed_routes_v1", `SELECT
        r.space_id, r.channel_id, lower(r.source_ref) AS source_ref, r.created_by, r.features_json
        FROM data.app_source_relations r
        JOIN data.app_connector_connections c ON c.connection_id = r.connection_id AND c.space_id = r.space_id
        JOIN data.channels channel ON channel.channel_id = r.channel_id AND channel.space_id = r.space_id
        WHERE c.provider_id = $1 AND ${LIVE_SOURCE_RELATION_SQL}
          AND r.source_kind = 'repository' AND lower(r.source_ref) = ANY($2::text[])
        ORDER BY r.updated_at DESC, r.channel_id LIMIT $3`, [SPACE_CONNECTOR.id, sourceRefs, limit], limit);
      return rows.map((row) => ({
        spaceId: String(row.space_id), channelId: String(row.channel_id), sourceRef: String(row.source_ref),
        authorityRootUserId: String(row.created_by), features: asStringList(row.features_json),
      }));
    });
  }

  /** Only the database mutation and its receipt run here. Provider calls and notifications stay outside. */
  private async applyCommand(scopeId: string, commandId: string, commandKind: string, requestDigest: string,
    at: string, apply: (tx: DatabaseTransaction) => Promise<Record<string, unknown>>): Promise<Record<string, unknown>> {
    const replay = { scopeKind: "user", scopeId, commandId, commandKind, requestDigest };
    const read = (tx: DatabaseTransaction) => readScopedCommandReplay(tx, "app_replay_read_v1", replay, reusedCommand);
    try {
      return await retryTransactionBeforeCommit(this.database, { requestId: commandId, operation: commandKind }, async tx => {
        const prior = await read(tx);
        if (prior) return { ...prior, reused: true };
        const result = await apply(tx);
        await storeScopedCommandReplay(tx, "app_replay_write_v1", { ...replay, result, at, ttlMs: REPLAY_TTL_MS });
        return result;
      });
    } catch (error) {
      if (!(error instanceof DatabaseCommitUnknownError)) throw error;
      // Only a matching scope, command kind and request digest can answer a lost COMMIT.
      try {
        const prior = await retryTransactionBeforeCommit(this.database, { requestId: commandId,
          operation: `${commandKind}.reconcile`, statement: "single_read" }, read);
        if (prior) return { ...prior, reused: true };
      } catch (readError) {
        linkDatabaseFailures(error, error, readError);
      }
      throw error;
    }
  }

  async upsert(input: { commandId: string; spaceId: string; actorUserId: string;
    provider: AppProviderPolicy; body: Record<string, unknown>; at: string }) {
    const commandId = text(input.commandId, "commandId", 200);
    const spaceId = text(input.spaceId, "spaceId", 300);
    const actorUserId = text(input.actorUserId, "actorUserId", 300);
    const providerId = text(input.provider.id, "provider.id", 80).toLowerCase();
    if (providerId === SPACE_CONNECTOR.id) throw new AppControlError("invalid_app_request", 400, "Built-in connection");
    const body = object(input.body, "body");
    const at = storedIso(input.at);
    const requestDigest = await digest({ ...input, at: undefined });
    return this.applyCommand(actorUserId, commandId, "app.connection.upsert", requestDigest, at,
      async (tx) => {
        await requireSpace(tx, spaceId, actorUserId, true);
        const id = `${spaceId}:${providerId}`;
        const current = await queryOne(tx, "app_connection_lock_v1",
          "SELECT * FROM data.app_connector_connections WHERE connection_id=$1 FOR UPDATE", [id]);
        const plan = parseAppGate<{
          returnCurrent: boolean; status: string; authMode: string; scopes: string[]; secretRefs: string[];
          capabilities: string[]; metadata: Record<string, unknown>; version: number; error: string | null;
        }>(planAppUpsertJson(
          encodeMbtSentinelJson(input.provider), encodeMbtSentinelJson(body),
          current ? encodeMbtSentinelJson(current) : "", Boolean(current),
        ));
        if (plan.returnCurrent && current) return { connection: await connection(tx, current), reused: false };
        const { status, authMode, scopes, secretRefs, capabilities, metadata, version, error } = plan;
        if (providerId === "stripe" && status === "disconnected") {
          await execQuery(tx, "stripe_disconnect_accounts_v1",
            "DELETE FROM data.app_stripe_account_grants WHERE connection_id=$1", [id]);
        }
        if (providerId === "wecom" && status === "disconnected") {
          await execQuery(tx, "wecom_disconnect_installation_v1",
            "DELETE FROM data.app_wecom_installations WHERE connection_id=$1", [id]);
          await execQuery(tx, "wecom_disconnect_attempt_v1",
            "DELETE FROM data.app_wecom_install_attempts WHERE connection_id=$1", [id]);
        }
        if (current) await execQuery(tx, "app_connection_update_v2", `UPDATE
          data.app_connector_connections SET provider_name=$1,status=$2,auth_mode=$3,scopes_json=$4::jsonb,
          secret_refs_json=$5::jsonb,capabilities_json=$6::jsonb,channel_ids_json=$7::jsonb,
          agent_id=NULL,metadata_json=$8::jsonb,version=$9,updated_at=$10,error=$11
          WHERE connection_id=$12 AND version=$13`, [input.provider.name, status, authMode,
          JSON.stringify(scopes), JSON.stringify(secretRefs), JSON.stringify(capabilities), "[]",
          JSON.stringify(metadata), version, at, error, id, current.version]);
        else await execQuery(tx, "app_connection_insert_v1", `INSERT INTO
          data.app_connector_connections (connection_id,space_id,provider_id,provider_name,status,auth_mode,
          scopes_json,secret_refs_json,capabilities_json,channel_ids_json,agent_id,created_by,metadata_json,
          search_rank_sequence,version,created_at,updated_at,last_checked_at,error)
          VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9::jsonb,$10::jsonb,$11,$12,$13::jsonb,
            $14,1,$15,$15,NULL,$16)`, [id, spaceId, providerId, input.provider.name, status,
          authMode, JSON.stringify(scopes), JSON.stringify(secretRefs), JSON.stringify(capabilities),
          "[]", null, actorUserId, JSON.stringify(metadata), `app-connection:${at}:${commandId}`, at, error]);
        const updated = await queryOne(tx, "app_connection_updated_v1",
          "SELECT * FROM data.app_connector_connections WHERE connection_id=$1 LIMIT 1", [id]);
        return { connection: await connection(tx, updated!), reused: false,
          ...githubInstallationsTouched(providerId, current, updated) };
      });
  }

  async command(input: Record<string, unknown>, kind: "delete" | "check" | "put-relation" |
    "remove-relation" | "record-execution" | "finalize-execution") {
    const commandId = text(input.commandId, "commandId", 200);
    const actor = appPrincipal(input);
    const at = storedIso(typeof input.at === "string" ? input.at : new Date().toISOString());
    const requestDigest = await digest({ ...input, at: undefined });
    return this.applyCommand(actor.id, commandId, `app.${kind}`, requestDigest, at, async tx => {
      if (kind === "delete") return this.deleteConnection(tx, input, actor);
      if (kind === "check") return this.checkConnection(tx, input, actor, at);
      if (kind === "put-relation") return this.putRelation(tx, input, actor, at);
      if (kind === "remove-relation") return this.removeRelation(tx, input, actor);
      if (kind === "record-execution") return this.recordExecution(tx, input, actor, at);
      return this.finalizeExecution(tx, input, actor, at);
    });
  }

  private async deleteConnection(tx: DatabaseTransaction, input: Record<string, unknown>, actor: AppPrincipal) {
    if (actor.kind !== "user") throw new AppControlError("forbidden", 403, "only users manage connections");
    const spaceId = text(input.spaceId, "spaceId", 300);
    await requireSpace(tx, spaceId, actor.id, true);
    const providerId = text(input.providerId, "providerId", 80).toLowerCase();
    if (providerId === SPACE_CONNECTOR.id) throw new AppControlError("invalid_app_request", 400, "Built-in connection");
    const row = await queryRequired(tx, "app_connection_delete_lock_v1",
      "SELECT * FROM data.app_connector_connections WHERE space_id=$1 AND provider_id=$2 FOR UPDATE",
      [spaceId, providerId], () => new AppControlError("app_connection_not_found", 404, "App connection not found"));
    await execQuery(tx, "app_relation_delete_connection_v1",
      "DELETE FROM data.app_source_relations WHERE connection_id=$1", [row.connection_id]);
    await execQuery(tx, "app_credential_delete_connection_v1",
      "DELETE FROM data.app_connector_credentials WHERE connection_id=$1", [row.connection_id]);
    await execQuery(tx, "app_action_request_delete_connection_v1",
      "DELETE FROM data.app_connector_action_requests WHERE connection_id=$1", [row.connection_id]);
    await execQuery(tx, "app_connection_delete_v1",
      "DELETE FROM data.app_connector_connections WHERE connection_id=$1 AND version=$2",
      [row.connection_id, row.version]);
    return { ok: true, reused: false };
  }

  private async checkConnection(tx: DatabaseTransaction, input: Record<string, unknown>, actor: AppPrincipal, at: string) {
    if (actor.kind !== "user") throw new AppControlError("forbidden", 403, "only users manage connections");
    const connectionId = text(input.connectionId, "connectionId", 300);
    const current = await queryRequired(tx, "app_connection_check_lock_v1",
      "SELECT * FROM data.app_connector_connections WHERE connection_id=$1 FOR UPDATE", [connectionId],
      () => new AppControlError("app_connection_not_found", 404, "App connection not found"));
    await requireSpace(tx, String(current.space_id), actor.id, true);
    const expected = Number(input.expectedVersion);
    if (!Number.isSafeInteger(expected) || Number(current.version) !== expected) throw new AppControlError(
      "version_conflict", 409, "App connection changed during provider check", true);
    const ok = input.ok === true;
    const message = text(input.message, "message", 240);
    // A passed check names the account it reached, or none; a failed one keeps the last name it had.
    const account = ok && typeof input.account === "string" && input.account.trim()
      ? text(input.account.trim(), "account", 200) : null;
    await execQuery(tx, "app_connection_check_v2", `UPDATE data.app_connector_connections SET
      status=$1,error=$2,last_checked_at=$3,updated_at=$3,version=version+1,
      metadata_json=CASE WHEN NOT $6::boolean THEN metadata_json
        WHEN $7::text IS NOT NULL THEN COALESCE(metadata_json,'{}'::jsonb)||jsonb_build_object('connectedAccount',$7::text)
        WHEN metadata_json IS NULL THEN NULL ELSE metadata_json-'connectedAccount' END
      WHERE connection_id=$4 AND version=$5`, [ok ? "configured" : "error", ok ? null : message,
      at, connectionId, expected, ok, account]);
    const updated = await queryOne(tx, "app_connection_checked_v1",
      "SELECT * FROM data.app_connector_connections WHERE connection_id=$1 LIMIT 1", [connectionId]);
    return { ok, connection: await connection(tx, updated!), checkedAt: at, message, reused: false };
  }

  private async putRelation(tx: DatabaseTransaction, input: Record<string, unknown>, actor: AppPrincipal, at: string) {
    const connectionId = text(input.connectionId, "connectionId", 300);
    const channelId = text(input.channelId, "channelId", 300);
    const sourceKind = text(input.sourceKind, "sourceKind", 80);
    const sourceRef = text(input.sourceRef, "sourceRef", 300);
    parseAppGate<string[]>(normalizeAppStringArrayJson(
      input.features === undefined ? "" : encodeMbtSentinelJson(input.features),
      input.features !== undefined, "features", "[]",
    ));
    if (sourceKind !== "repository" && sourceKind !== "issue" && sourceKind !== "workflow_run") {
      throw new AppControlError("invalid_app_request", 400, "sourceKind is invalid");
    }
    const current = await queryOne(tx, "app_relation_connection_v1",
      "SELECT * FROM data.app_connector_connections WHERE connection_id=$1 LIMIT 1", [connectionId]);
    if (!current || current.status !== "configured") throw new AppControlError(
      "app_connection_not_found", 404, "Configured app connection not found");
    const authorized = await appChannelCapability(tx, channelId, actor, "app_new_work");
    if (authorized.spaceId !== current.space_id) throw new AppControlError("channel_not_found", 404, "Channel not found");
    // Imported subscriptions keep their opaque identity when subscribed again.
    // Keep the Channel -> relation lock order used by subscription removal.
    const existing = await queryOne(tx, "app_relation_lock_v2", `SELECT * FROM data.app_source_relations
      WHERE connection_id=$1 AND channel_id=$2 AND source_kind=$3 AND source_ref=$4 FOR UPDATE`,
    [connectionId, channelId, sourceKind, sourceRef]);
    const { relationId, features: mergedFeatures } = parseAppGate<{
      relationId: string; features: string[]; version: number;
    }>(planAppPutRelationJson(
      connectionId, channelId, sourceKind, sourceRef,
      input.features === undefined ? "" : encodeMbtSentinelJson(input.features),
      input.features !== undefined,
      existing ? String(existing.relation_id) : undefined,
      encodeMbtSentinelJson(existing?.features_json ?? []),
      Number(existing?.version ?? 0),
    ));
    await execQuery(tx, "app_relation_upsert_v1", `INSERT INTO data.app_source_relations
      (relation_id,connection_id,space_id,channel_id,source_kind,source_ref,features_json,version,
       created_by,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11)
      ON CONFLICT (relation_id) DO UPDATE SET features_json=EXCLUDED.features_json,
        version=data.app_source_relations.version+1,updated_at=EXCLUDED.updated_at`,
    [relationId, connectionId, current.space_id, channelId, sourceKind, sourceRef, JSON.stringify(mergedFeatures),
      Number(existing?.version ?? 0) + 1, existing?.created_by ?? actor.id, existing?.created_at ?? at, at]);
    const updated = await queryOne(tx, "app_relation_updated_v1",
      "SELECT * FROM data.app_source_relations WHERE relation_id=$1 LIMIT 1", [relationId]);
    return { relation: relation(updated!), reused: false,
      ...githubInstallationsTouched(String(current.provider_id), current) };
  }

  private async removeRelation(tx: DatabaseTransaction, input: Record<string, unknown>, actor: AppPrincipal) {
    const relationId = text(input.relationId, "relationId", 300);
    const missing = () => new AppControlError("source_relation_not_found", 404, "Source relation not found");
    const target = await queryRequired(tx, "app_relation_remove_target_v1",
      "SELECT channel_id FROM data.app_source_relations WHERE relation_id=$1", [relationId], missing);
    // Subscription writers share Channel -> relation order with guarded message effects.
    await appChannelCapability(tx, String(target.channel_id), actor, "app_terminalize");
    const row = await queryRequired(tx, "app_relation_remove_lock_v1",
      "SELECT * FROM data.app_source_relations WHERE relation_id=$1 FOR UPDATE", [relationId], missing);
    if (row.channel_id !== target.channel_id) throw new AppControlError("source_relation_changed", 409, "Source relation changed");
    await execQuery(tx, "app_relation_remove_v1",
      "DELETE FROM data.app_source_relations WHERE relation_id=$1 AND version=$2", [relationId, row.version]);
    return { ok: true, reused: false };
  }

  private async recordExecution(tx: DatabaseTransaction, input: Record<string, unknown>, actor: AppPrincipal, at: string) {
    const executionId = text(input.executionId, "executionId", 300);
    const connectionId = text(input.connectionId, "connectionId", 300);
    const channelId = text(input.channelId, "channelId", 300);
    const conn = await queryRequired(tx, "app_execution_connection_v1",
      "SELECT * FROM data.app_connector_connections WHERE connection_id=$1 LIMIT 1", [connectionId],
      () => new AppControlError("app_connection_not_found", 404, "App connection not found"));
    const authorized = await appChannelCapability(tx, channelId, actor, "app_new_work");
    if (authorized.spaceId !== conn.space_id) throw new AppControlError("channel_not_found", 404, "Channel not found");
    const exists = await queryOne(tx, "app_execution_exists_v1",
      "SELECT execution_id FROM data.app_connector_executions WHERE execution_id=$1 LIMIT 1", [executionId]);
    if (exists) throw new AppControlError("execution_exists", 409, "App execution already exists");
    await execQuery(tx, "app_execution_record_v3", `INSERT INTO data.app_connector_executions
      (execution_id,space_id,channel_id,message_id,provider_id,provider_name,action_id,action_label,
       status,dispatch_state,reason,connection_id,result_channel_id,result_summary,requested_by,
       requested_by_label,retry_command,result_visibility,requested_by_agent,requested_by_harness,version,created_at,updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'queued','pending',NULL,$9,NULL,NULL,$10,$11,$13,$14,$15,$16,1,$12,$12)`, [
      executionId, conn.space_id, channelId, text(input.messageId, "messageId", 300),
      conn.provider_id, conn.provider_name, optText(input.actionId, "actionId", 100),
      optText(input.actionLabel, "actionLabel", 120), connectionId, actor.id,
      optText(input.requestedByLabel, "requestedByLabel", 120), at, optText(input.retryCommand, "retryCommand", 4000),
      input.resultVisibility === undefined ? null : visibility(input.resultVisibility),
      optText(input.requestedByAgent, "requestedByAgent", 120), optText(input.requestedByAgentHarness, "requestedByAgentHarness", 80)]);
    const created = await queryOne(tx, "app_execution_recorded_v1",
      "SELECT * FROM data.app_connector_executions WHERE execution_id=$1 LIMIT 1", [executionId]);
    return { execution: execution(created!), reused: false };
  }

  private async finalizeExecution(tx: DatabaseTransaction, input: Record<string, unknown>, actor: AppPrincipal, at: string) {
    const executionId = text(input.executionId, "executionId", 300);
    const current = await queryRequired(tx, "app_execution_finalize_lock_v1",
      "SELECT * FROM data.app_connector_executions WHERE execution_id=$1 FOR UPDATE", [executionId],
      () => new AppControlError("execution_not_found", 404, "App execution not found"));
    await appChannelCapability(tx, String(current.channel_id), actor, "app_terminalize");
    const expected = Number(input.expectedVersion);
    const status = text(input.status, "status", 80);
    const remedy = optText(input.remedy, "remedy", 120);
    throwAppGate(validateAppFinalizeExecution(
      expected, Number(current.version), String(current.dispatch_state ?? ""), status, remedy ?? undefined,
    ));
    await execQuery(tx, "app_execution_finalize_v2", `UPDATE data.app_connector_executions SET
      status=$1,reason=$2,result_channel_id=$3,result_summary=$4,remedy=$8,dispatch_state='terminal',
      version=version+1,updated_at=$5 WHERE execution_id=$6 AND version=$7 AND dispatch_state='pending'`,
    [status, optText(input.reason, "reason", 500), optText(input.resultChannelId, "resultChannelId", 300),
      optText(input.resultSummary, "resultSummary", 1000), at, executionId, expected, remedy]);
    const updated = await queryOne(tx, "app_execution_finalized_v1",
      "SELECT * FROM data.app_connector_executions WHERE execution_id=$1 LIMIT 1", [executionId]);
    return { execution: execution(updated!), reused: false };
  }
}
