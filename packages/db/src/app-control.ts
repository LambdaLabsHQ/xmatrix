import type { QueryResultRow } from "pg";
import { SPACE_CONNECTOR } from "@xmatrix/protocol";
import { STRIPE_NATIVE_GRANT_SQL } from "./stripe-account-routing.js";
import { RESOURCE_PAGE_SIZE, resourcePages } from "./resource-pages.js";
import { commandDigest as digest } from "./command-digest.js";

import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import {
  channelCapabilityPredicate,
  requireChannelCapability,
  type ChannelCapabilityGrant,
} from "./channel-capability-policy.js";
import { spaceMemberRole } from "./space-members.js";
import { readsOnly } from "./space-roles.js";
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


function iso(value: string | Date): string {
  return new Date(value).toISOString();
}

function boundedRetirement(input: { requestId: string; appClientId: string; installationId: string; at: string; limit: number },
  idPattern: RegExp, invalid: string) {
  const appClientId = text(input.appClientId, "appClientId", 256);
  const installationId = text(input.installationId, "installationId", 128);
  const at = iso(input.at);
  const withinLimit = Number.isSafeInteger(input.limit) && input.limit >= 1 && input.limit <= 100;
  if (!idPattern.test(installationId) || !withinLimit) throw new AppControlError("invalid_app_request", 400, invalid);
  return { requestId: text(input.requestId, "requestId", 200), appClientId, installationId, at };
}

function array(value: unknown, field: string, fallback: string[] = []): string[] {
  if (value === undefined) return fallback;
  if (!Array.isArray(value) || value.length > 200 || value.some((item) =>
    typeof item !== "string" || !item.trim() || item.length > 300)) {
    throw new AppControlError("invalid_app_request", 400, `${field} is invalid`);
  }
  return Array.from(new Set(value.map((item) => String(item).trim()))).sort();
}

/**
 * Adds each `metadataAppend` value to its string-list field, keeping every
 * other field and every value already listed. Runs under the connection's
 * row lock, so concurrent appends (a second org's install) cannot drop each
 * other; an already-listed value is a no-op.
 */
export function appendMetadataLists(metadata: Record<string, unknown>, append: unknown): Record<string, unknown> {
  if (append === undefined) return metadata;
  if (!append || typeof append !== "object" || Array.isArray(append)) {
    throw new AppControlError("invalid_app_request", 400, "metadataAppend is invalid");
  }
  const merged = { ...metadata };
  for (const [field, raw] of Object.entries(append as Record<string, unknown>)) {
    const value = typeof raw === "string" ? raw.trim() : "";
    if (!value || value.length > 300) {
      throw new AppControlError("invalid_app_request", 400, "metadataAppend is invalid");
    }
    const existing = merged[field];
    if (existing !== undefined && !Array.isArray(existing)) {
      throw new AppControlError("invalid_app_request", 400, "metadataAppend field is not a list");
    }
    const list = ((existing as unknown[] | undefined) ?? []).filter((item): item is string =>
      typeof item === "string");
    if (list.includes(value)) continue;
    merged[field] = [...list, value];
  }
  return merged;
}

function pageCursor(value: unknown, arity: number): string[] | null {
  if (typeof value !== "string" || !value) return null;
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) && parsed.length === arity &&
      parsed.every((item) => typeof item === "string") ? parsed as string[] : null;
  } catch {
    return null;
  }
}

async function requireSpace(tx: DatabaseTransaction, spaceId: string, userId: string, write: boolean, use = false) {
  const role = await spaceMemberRole(tx, "app_space_role_v1", spaceId, userId);
  if (!role || (write && role !== "owner" && role !== "admin") || (use && readsOnly(role))) {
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
    const rows = await tx.query<QueryResultRow>({ name: "app_connection_relations_v3", text: `SELECT
      relation_id,connection_id,source_kind,source_ref,features_json,updated_at FROM (SELECT
        relation_id,connection_id,source_kind,source_ref,features_json,updated_at,row_number() OVER (
          PARTITION BY connection_id ORDER BY source_kind,source_ref) AS position
        FROM data.app_source_relations WHERE connection_id=ANY($1::text[]) AND channel_id=$2) ranked
      WHERE position<=$3 ORDER BY connection_id,source_kind,source_ref`,
    values: [batch, channelId, RELATIONS_PER_CONNECTION], maxRows: batch.length * RELATIONS_PER_CONNECTION });
    for (const row of rows) {
      const id = String(row.connection_id);
      const list = byConnection.get(id) ?? [];
      list.push({ id: String(row.relation_id), kind: String(row.source_kind), source: String(row.source_ref),
        features: row.features_json, updatedAt: iso(row.updated_at as string | Date) });
      byConnection.set(id, list);
    }
  }
  return byConnection;
}

async function credentialMetaByConnection(tx: DatabaseTransaction, connectionIds: string[]) {
  const rows = await tx.query<QueryResultRow>({ name: "app_connection_credential_fields_v3", text: `SELECT
    connection_id,field_names_json,updated_at,version FROM data.app_connector_credentials WHERE connection_id=ANY($1::text[])`,
  values: [connectionIds], maxRows: connectionIds.length });
  return new Map(rows.map((row) => [String(row.connection_id), {
    fields: Array.isArray(row.field_names_json) ? (row.field_names_json as unknown[]).map(String) : [],
    updatedAt: row.updated_at ? iso(row.updated_at as string | Date) : undefined,
    version: row.version === undefined || row.version === null ? undefined : Number(row.version),
  }]));
}

/** Who handed each linked GitHub installation to its Space, as GitHub Connect recorded it. */
async function githubLinksByConnection(tx: DatabaseTransaction, connectionIds: string[]) {
  const byConnection = new Map<string, { installationId: string; githubUserId: number }[]>();
  if (connectionIds.length === 0) return byConnection;
  const rows = [];
  for await (const page of resourcePages((after: [string, string] | null) => tx.query<QueryResultRow>({
    name: "app_connection_github_links_v2", text: `SELECT connection_id,installation_id,github_user_id
      FROM data.app_github_installation_links WHERE connection_id=ANY($1::text[])
        AND ($2::text IS NULL OR (connection_id,installation_id)>($2,$3))
      ORDER BY connection_id,installation_id LIMIT $4`,
    values: [connectionIds, after?.[0] ?? null, after?.[1] ?? null, RESOURCE_PAGE_SIZE], maxRows: RESOURCE_PAGE_SIZE }),
  (row): [string, string] => [String(row.connection_id), String(row.installation_id)])) rows.push(...page);
  for (const row of rows) {
    const id = String(row.connection_id);
    byConnection.set(id, [...byConnection.get(id) ?? [],
      { installationId: String(row.installation_id), githubUserId: Number(row.github_user_id) }]);
  }
  return byConnection;
}

/** Connection rows as the App authority returns them, reading their details in a few queries. */
async function connectionViews(tx: DatabaseTransaction, rows: QueryResultRow[], channelId?: string) {
  if (rows.length === 0) return [];
  const ids = rows.map((row) => String(row.connection_id));
  const subscriptions = channelId ? await relationsByConnection(tx, ids, channelId) : new Map<string, Subscription[]>();
  const credentialMeta = await credentialMetaByConnection(tx, ids);
  const credentials = new Map([...credentialMeta.entries()].map(([id, meta]) => [id, meta.fields]));
  const nativeStripe = await tx.query<QueryResultRow>({ name: "stripe_connection_fields_v1", text: `SELECT DISTINCT connection_id
    FROM data.app_stripe_account_grants WHERE connection_id=ANY($1::text[])`, values: [ids], maxRows: ids.length });
  for (const row of nativeStripe) credentials.set(String(row.connection_id), ["stripeAccounts"]);
  const githubLinks = await githubLinksByConnection(tx,
    rows.filter((row) => row.provider_id === "github").map((row) => String(row.connection_id)));
  return rows.map((row) => {
    const id = String(row.connection_id);
    const subscribed = subscriptions.get(id) ?? [];
    const credMeta = credentialMeta.get(id);
    return { id, spaceId: String(row.space_id), providerId: String(row.provider_id),
      providerName: String(row.provider_name), status: String(row.status), authMode: String(row.auth_mode),
      scopes: row.scopes_json, secretRefs: row.secret_refs_json, capabilities: row.capabilities_json,
      channelIds: [], credentialFields: credentials.get(id) ?? [],
      ...(credMeta?.updatedAt ? { credentialUpdatedAt: credMeta.updatedAt } : {}),
      ...(credMeta?.version !== undefined ? { credentialVersion: credMeta.version } : {}),
      createdBy: String(row.created_by), createdAt: iso(row.created_at as string | Date),
      updatedAt: iso(row.updated_at as string | Date),
      ...(row.last_checked_at ? { lastCheckedAt: iso(row.last_checked_at as string | Date) } : {}),
      ...(row.error ? { error: String(row.error) } : {}),
      ...(row.metadata_json ? { metadata: row.metadata_json } : {}), version: Number(row.version),
      ...(row.provider_id === "github" ? { githubLinks: githubLinks.get(id) ?? [] } : {}),
      ...(channelId ? { channelState: { channelId,
        enabled: true,
        bound: subscribed.length > 0, subscriptions: subscribed } } : {}) };
  });
}

async function connection(tx: DatabaseTransaction, row: QueryResultRow, channelId?: string) {
  return (await connectionViews(tx, [row], channelId))[0]!;
}

/**
 * An App execution row as every App authority returns it. The authorities
 * store its id and times differently, so they pass those in already read.
 */
function visibility(value: unknown): "public" | "private" {
  if (value === "public" || value === "private") return value;
  throw new AppControlError("invalid_app_request", 400, "execution result visibility is invalid");
}

/** A stored remedy code, `reconnect` or `credential:<field>`, as the execution reports it. */
function appExecutionRemedy(code: string) {
  return code === "reconnect" ? { kind: "reconnect" as const }
    : { kind: "credential" as const, field: code.slice("credential:".length) };
}

export function appExecutionView(row: Record<string, unknown>,
  stored: { id: string; createdAt: string; updatedAt: string }) {
  return { id: stored.id, spaceId: String(row.space_id), channelId: String(row.channel_id),
    messageId: String(row.message_id), providerId: String(row.provider_id),
    providerName: String(row.provider_name), ...(row.action_id ? { actionId: String(row.action_id) } : {}),
    ...(row.action_label ? { actionLabel: String(row.action_label) } : {}), status: String(row.status),
    ...(row.reason ? { reason: String(row.reason) } : {}),
    ...(row.connection_id ? { connectionId: String(row.connection_id) } : {}),
    ...(row.result_channel_id ? { resultChannelId: String(row.result_channel_id) } : {}),
    ...(row.result_summary ? { resultSummary: String(row.result_summary) } : {}),
    requestedBy: String(row.requested_by),
    ...(row.requested_by_label ? { requestedByLabel: String(row.requested_by_label) } : {}),
    ...(row.requested_by_agent ? { requestedByAgent: String(row.requested_by_agent) } : {}),
    ...(row.requested_by_harness ? { requestedByAgentHarness: String(row.requested_by_harness) } : {}),
    ...(row.remedy ? { remedy: appExecutionRemedy(String(row.remedy)) } : {}),
    ...(row.retry_command ? { retryable: true } : {}),
    ...(row.result_visibility ? { resultVisibility: String(row.result_visibility) } : {}),
    version: Number(row.version), createdAt: stored.createdAt, updatedAt: stored.updatedAt };
}

function execution(row: QueryResultRow) {
  return appExecutionView(row, { id: String(row.execution_id), createdAt: iso(row.created_at as string | Date),
    updatedAt: iso(row.updated_at as string | Date) });
}

function relation(row: QueryResultRow) {
  return { id: String(row.relation_id), connectionId: String(row.connection_id),
    spaceId: String(row.space_id), channelId: String(row.channel_id), kind: String(row.source_kind),
    source: String(row.source_ref), features: row.features_json, version: Number(row.version),
    createdBy: String(row.created_by), createdAt: iso(row.created_at as string | Date),
    updatedAt: iso(row.updated_at as string | Date) };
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
  return value === "issue" || value === "workflow_run" ? value : "repository";
}

/** A route read's source and bound, shared by every ingress that resolves subscriptions. */
function routeRead(input: { sourceRef: string; limit: number }): { sourceRef: string; limit: number } {
  const sourceRef = text(input.sourceRef, "sourceRef", 300).toLowerCase();
  const limit = Number(input.limit);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1_001) throw new AppControlError(
    "invalid_app_request", 400, "limit is invalid");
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

/** A connection `c` linked to GitHub App installation `$1`, by its one id or its list. */
const GITHUB_INSTALLATION_LINKED_SQL = `(c.metadata_json->>'installationId'=$1 OR EXISTS (
            SELECT 1 FROM jsonb_array_elements_text(CASE
              WHEN jsonb_typeof(c.metadata_json->'installationIds')='array'
              THEN c.metadata_json->'installationIds' ELSE '[]'::jsonb END) AS linked(value)
            WHERE linked.value=$1))`;

function githubInstallationIds(row: QueryResultRow | undefined): string[] {
  const metadata = row?.metadata_json && typeof row.metadata_json === "object" && !Array.isArray(row.metadata_json)
    ? row.metadata_json as Record<string, unknown> : {};
  const listed = Array.isArray(metadata.installationIds) ? metadata.installationIds : [];
  return [metadata.installationId, ...listed].filter((id): id is string => typeof id === "string" && id.length > 0);
}

/**
 * The GitHub App installations whose subscriptions a write may have widened:
 * every installation the connection was or now is linked to. The Hub tells
 * each one's subscription index to read again before it answers.
 */
function githubInstallationsTouched(providerId: string, ...rows: (QueryResultRow | undefined)[]):
  { githubInstallations?: string[] } {
  if (providerId !== "github") return {};
  const ids = [...new Set(rows.flatMap(githubInstallationIds))];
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
    const requestId = text(input.requestId, "requestId", 200);
    const spaceId = text(input.spaceId, "spaceId", 300);
    const actorUserId = text(input.actorUserId, "actorUserId", 300);
    const after = pageCursor(input.cursor, 2);
    const limit = Number(input.limit);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new AppControlError(
      "invalid_app_request", 400, "limit is invalid");
    return this.read({ requestId, operation: "app.connections.list" }, async (tx) => {
      await requireSpace(tx, spaceId, actorUserId, false, input.use);
      if (input.channelId) await connectionChannel(tx, input.channelId, actorUserId, spaceId, input.use, false);
      const rows = await tx.query<QueryResultRow>({ name: "app_connections_list_v1", text: `SELECT *
        FROM data.app_connector_connections WHERE space_id=$1
          AND ($2::text IS NULL OR (provider_id,connection_id)>($2,$3))
        ORDER BY provider_id,connection_id LIMIT $4`, values: [spaceId, after?.[0] ?? null,
        after?.[1] ?? null, limit + 1], maxRows: limit + 1 });
      const page = rows.slice(0, limit);
      return { connections: await connectionViews(tx, page, input.channelId),
        cursor: rows.length > limit && page.at(-1) ? JSON.stringify([
          String(page.at(-1)!.provider_id), String(page.at(-1)!.connection_id)]) : null };
    });
  }

  async getConnection(input: { requestId: string; connectionId: string; actorUserId: string;
    channelId?: string; use?: boolean; allowMissing?: boolean }) {
    const requestId = text(input.requestId, "requestId", 200);
    const connectionId = text(input.connectionId, "connectionId", 300);
    const actorUserId = text(input.actorUserId, "actorUserId", 300);
    return this.read({ requestId, operation: "app.connection.get" }, async (tx) => {
      const rows = await tx.query<QueryResultRow>({ name: "app_connection_get_v1", text: `SELECT *
        FROM data.app_connector_connections WHERE connection_id=$1 LIMIT 1`,
      values: [connectionId], maxRows: 1 });
      if (!rows[0]) {
        if (input.allowMissing) return { connection: null };
        throw new AppControlError("app_connection_not_found", 404, "App connection not found");
      }
      await requireSpace(tx, String(rows[0].space_id), actorUserId, false, input.use);
      if (input.channelId) await connectionChannel(tx, input.channelId, actorUserId, String(rows[0].space_id), input.use, false);
      return { connection: await connection(tx, rows[0], input.channelId) };
    });
  }

  /** A signature-verified GitHub event invalidates selection caches, never grants
   * access. The connection version fences old edge-cache writes in every region. */
  async invalidateGitHubRepositoryCatalog(input: { requestId: string; installationId: string; limit: number }) {
    const requestId = text(input.requestId, "requestId", 200);
    const installationId = text(input.installationId, "installationId", 20);
    if (!/^[1-9][0-9]{0,19}$/u.test(installationId) || !Number.isSafeInteger(input.limit) ||
        input.limit < 1 || input.limit > 1000) throw new AppControlError("invalid_app_request", 400,
      "Invalid GitHub catalog invalidation");
    // Only the database cache fence is replayed. Client notification stays
    // outside, and a lost COMMIT still fails for webhook redelivery.
    return retryTransactionBeforeCommit(this.database, { requestId, operation: "app.github-catalog.invalidate" }, async tx => {
      const rows = await tx.query<QueryResultRow>({ name: "app_github_catalog_connections_v1", text: `SELECT
        c.connection_id,c.space_id FROM data.app_connector_connections c
        WHERE c.provider_id='github' AND c.status='configured' AND ${GITHUB_INSTALLATION_LINKED_SQL}
        ORDER BY c.connection_id LIMIT $2 FOR UPDATE`, values: [installationId, input.limit + 1],
      maxRows: input.limit + 1 });
      if (rows.length > input.limit) throw new AppControlError("app_catalog_limit", 503,
        "GitHub catalog invalidation exceeds its bound", true);
      if (rows.length) await tx.query({ name: "app_github_catalog_invalidate_v1", text: `UPDATE
        data.app_connector_connections SET version=version+1 WHERE connection_id=ANY($1::text[])`,
      values: [rows.map(row => String(row.connection_id))], maxRows: 0 });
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
    const requestId = text(input.requestId, "requestId", 200);
    const spaceId = text(input.spaceId, "spaceId", 300);
    const actorUserId = text(input.actorUserId, "actorUserId", 300);
    const at = iso(input.at);
    if (!Number.isSafeInteger(input.githubUserId) || input.githubUserId < 1 || !Array.isArray(input.installationIds) ||
        input.installationIds.length > 100 ||
        input.installationIds.some((id) => typeof id !== "string" || !/^[1-9][0-9]{0,19}$/u.test(id))) {
      throw new AppControlError("invalid_app_request", 400, "Invalid GitHub installation link record");
    }
    const connectionId = `${spaceId}:github`;
    return this.database.transaction({ requestId, operation: "app.github-links.record" }, async (tx) => {
      await requireSpace(tx, spaceId, actorUserId, true);
      const rows = await tx.query<QueryResultRow>({ name: "app_github_links_connection_v1", text: `SELECT metadata_json
        FROM data.app_connector_connections WHERE connection_id=$1 AND space_id=$2 FOR UPDATE`,
      values: [connectionId, spaceId], maxRows: 1 });
      if (!rows[0]) return { recorded: [] as string[] };
      const linked = githubInstallationIds(rows[0]);
      const recorded = [...new Set(input.installationIds)].filter((id) => linked.includes(id));
      await tx.query({ name: "app_github_links_prune_v1", text: `DELETE FROM data.app_github_installation_links
        WHERE connection_id=$1 AND NOT (installation_id=ANY($2::text[]))`, values: [connectionId, linked], maxRows: 0 });
      if (recorded.length > 0) {
        await tx.query({ name: "app_github_links_record_v1", text: `INSERT INTO
          data.app_github_installation_links (connection_id,space_id,installation_id,github_user_id,linked_by,linked_at)
          SELECT $1,$2,installation_id,$4,$5,$6 FROM unnest($3::text[]) AS installation_id
          ON CONFLICT (connection_id,installation_id) DO UPDATE SET github_user_id=EXCLUDED.github_user_id,
            linked_by=EXCLUDED.linked_by,linked_at=EXCLUDED.linked_at`,
        values: [connectionId, spaceId, recorded, input.githubUserId, actorUserId, at], maxRows: 0 });
        // Confirmation is also an explicit request for fresh provider evidence,
        // even when the linking user and installation ids stayed the same.
        await tx.query({ name: "app_github_links_catalog_invalidate_v1", text: `UPDATE
          data.app_connector_connections SET version=version+1 WHERE connection_id=$1`,
        values: [connectionId], maxRows: 0 });
      }
      return { recorded };
    });
  }

  async listExecutions(input: { requestId: string; spaceId: string; actorUserId: string;
    cursor?: string | null; limit: number; providerIds?: readonly string[] }) {
    const after = pageCursor(input.cursor, 2);
    const limit = Number(input.limit);
    const providerIds = input.providerIds?.length
      ? [...new Set(input.providerIds.map((id) => text(id, "providerId", 120)))]
      : null;
    return this.read({ requestId: text(input.requestId, "requestId", 200),
      operation: "app.executions.list" }, async (tx) => {
      const spaceId = text(input.spaceId, "spaceId", 300);
      const actorUserId = text(input.actorUserId, "actorUserId", 300);
      await requireSpace(tx, spaceId, actorUserId, false);
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new AppControlError(
        "invalid_app_request", 400, "limit is invalid");
      const channelPredicate = channelCapabilityPredicate({
        capability: "app_history_read",
        channelAlias: "c",
        principalKindSql: "'user'",
        principalIdSql: "$5::text",
      });
      const rows = await tx.query<QueryResultRow>({ name: "app_executions_list_v3", text: `SELECT e.*
        FROM data.app_connector_executions e
        JOIN data.channels c ON c.space_id=e.space_id AND c.channel_id=e.channel_id
        WHERE e.space_id=$1
          AND (${channelPredicate})
          AND ($6::text[] IS NULL OR e.provider_id = ANY($6::text[]))
          AND ($2::timestamptz IS NULL OR (e.created_at,e.execution_id)<($2,$3))
        ORDER BY e.created_at DESC,e.execution_id DESC LIMIT $4`, values: [spaceId,
        after?.[0] ?? null, after?.[1] ?? null, limit + 1, actorUserId, providerIds], maxRows: limit + 1 });
      const page = rows.slice(0, limit);
      return { executions: page.map(execution), cursor: rows.length > limit && page.at(-1)
        ? JSON.stringify([iso(page.at(-1)!.created_at as string | Date),
          String(page.at(-1)!.execution_id)]) : null };
    });
  }

  /** What a read needs to run again: its command, visibility, Channel and requester. Space members only. */
  async executionRetry(input: { requestId: string; spaceId: string; executionId: string; actorUserId: string }) {
    return this.read({ requestId: text(input.requestId, "requestId", 200),
      operation: "app.executions.retry" }, async (tx) => {
      const spaceId = text(input.spaceId, "spaceId", 300);
      const actorUserId = text(input.actorUserId, "actorUserId", 300);
      // Running a read is using the Space's apps, which a participant or viewer may not.
      await requireSpace(tx, spaceId, actorUserId, false, true);
      const rows = await tx.query<QueryResultRow>({ name: "app_execution_retry_v1", text: `SELECT
        channel_id,requested_by,retry_command,result_visibility FROM data.app_connector_executions
        WHERE space_id=$1 AND execution_id=$2 LIMIT 1`,
      values: [spaceId, text(input.executionId, "executionId", 300)], maxRows: 1 });
      const row = rows[0];
      if (!row) throw new AppControlError("execution_not_found", 404, "App execution not found");
      await appChannelCapability(tx, String(row.channel_id), { kind: "user", id: actorUserId }, "app_history_read");
      return { channelId: String(row.channel_id), requestedBy: String(row.requested_by),
        ...(row.retry_command && row.result_visibility ? { command: String(row.retry_command),
          visibility: row.result_visibility === "private" ? "private" as const : "public" as const } : {}) };
    });
  }

  async listRelations(input: { requestId: string; channelId: string; principal: AppPrincipal;
    cursor?: string | null; limit: number }) {
    const after = pageCursor(input.cursor, 4);
    const limit = Number(input.limit);
    return this.read({ requestId: text(input.requestId, "requestId", 200),
      operation: "app.relations.list" }, async (tx) => {
      await appChannelCapability(tx, text(input.channelId, "channelId", 300),
        input.principal, "app_history_read");
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new AppControlError(
        "invalid_app_request", 400, "limit is invalid");
      const rows = await tx.query<QueryResultRow>({ name: "app_relations_list_v1", text: `SELECT *
        FROM data.app_source_relations WHERE channel_id=$1 AND ($2::text IS NULL OR
          (connection_id,source_kind,source_ref,relation_id)>($2,$3,$4,$5))
        ORDER BY connection_id,source_kind,source_ref,relation_id LIMIT $6`, values: [input.channelId,
        after?.[0] ?? null, after?.[1] ?? null, after?.[2] ?? null, after?.[3] ?? null,
        limit + 1], maxRows: limit + 1 });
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
    requestId: string;
    installationId: string;
    sourceRefs: string[];
    feature: string;
    limit: number;
  }): Promise<PostgresGitHubSubscriptionRoute[]> {
    const installationId = text(input.installationId, "installationId", 100);
    const feature = text(input.feature, "feature", 40);
    if (!Array.isArray(input.sourceRefs) || input.sourceRefs.length < 1 || input.sourceRefs.length > 20) {
      throw new AppControlError("invalid_app_request", 400, "sourceRefs is invalid");
    }
    const sourceRefs = input.sourceRefs.map((sourceRef) => routeRead({ sourceRef, limit: input.limit }).sourceRef);
    const { limit } = routeRead({ sourceRef: sourceRefs[0]!, limit: input.limit });
    return this.database.transaction({ requestId: text(input.requestId, "requestId", 200),
      operation: "app.github-subscription-routes", statement: "single_read" }, async (tx) => {
      const rows = await tx.query<QueryResultRow>({ name: "app_github_subscription_routes_v10", text: `SELECT
        r.relation_id,r.space_id,r.channel_id,r.connection_id,r.created_by,r.created_at,r.source_kind,lower(r.source_ref) AS source_ref,
        r.features_json
        FROM data.app_source_relations r JOIN data.app_connector_connections c
          ON c.connection_id=r.connection_id AND c.space_id=r.space_id
        JOIN data.channels channel ON channel.channel_id=r.channel_id
          AND channel.space_id=r.space_id
        WHERE c.provider_id='github' AND ${LIVE_SOURCE_RELATION_SQL}
          AND r.source_kind IN ('repository','issue','workflow_run') AND lower(r.source_ref)=ANY($2::text[])
          AND jsonb_typeof(r.features_json)='array' AND r.features_json ? $4
          AND ${GITHUB_INSTALLATION_LINKED_SQL}
        ORDER BY r.channel_id,r.space_id,r.connection_id,r.source_kind,lower(r.source_ref) LIMIT $3`,
      values: [installationId, sourceRefs, limit, feature], maxRows: limit });
      return rows.map((row) => ({ relationId: String(row.relation_id), installationId, sourceRef: String(row.source_ref),
        sourceKind: githubSourceKind(row.source_kind),
        createdAt: iso(row.created_at as string | Date),
        spaceId: String(row.space_id), channelId: String(row.channel_id),
        connectionId: String(row.connection_id), authorityRootUserId: String(row.created_by),
        features: Array.isArray(row.features_json) ? (row.features_json as unknown[]).map(String) : [] }));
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
    if (!Number.isSafeInteger(input.limit) || input.limit < 1 || input.limit > 10_000) {
      throw new AppControlError("invalid_app_request", 400, "limit is invalid");
    }
    return this.database.transaction({ requestId: text(input.requestId, "requestId", 200),
      operation: "app.github-subscribed-sources", statement: "single_read" }, async (tx) => {
      const rows = await tx.query<QueryResultRow>({ name: "app_github_subscribed_sources_v2", text: `SELECT
        DISTINCT r.source_kind,lower(r.source_ref) AS source_ref,feature.value AS feature
        FROM data.app_source_relations r JOIN data.app_connector_connections c
          ON c.connection_id=r.connection_id AND c.space_id=r.space_id
        CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(r.features_json)='array'
          THEN r.features_json ELSE '[]'::jsonb END) AS feature(value)
        WHERE c.provider_id='github' AND r.source_kind IN ('repository','issue','workflow_run')
          AND ${GITHUB_INSTALLATION_LINKED_SQL}
        LIMIT $2`, values: [installationId, input.limit], maxRows: input.limit });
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
    if (!["slack", "linear"].includes(providerId) || !Number.isSafeInteger(input.limit) ||
        input.limit < 1 || input.limit > 100) throw new AppControlError("invalid_app_request", 400, "Invalid OAuth event route");
    return this.database.transaction({ requestId: text(input.requestId, "requestId", 200),
      operation: "app.oauth-event-connections", statement: "single_read" }, async (tx) => {
      const rows = await tx.query<QueryResultRow>({ name: "app_oauth_event_connections_v3", text: `SELECT
        i.connection_id,i.space_id,i.credential_version,i.grant_generation,c.status,
        (i.provider_id<>'slack' OR ${SLACK_WORKSPACE_OWNED_SQL("i", "$5::timestamptz")}) AS owned
        FROM data.app_connector_oauth_installations i
        JOIN data.app_connector_connections c ON ${SLACK_WORKSPACE_HELD_SQL("i", "c", "k")}
        WHERE i.provider_id=$1 AND i.app_client_id=$2 AND i.installation_id=$3
          AND NOT EXISTS (SELECT 1 FROM data.space_deletions d WHERE d.space_id=i.space_id)
        ORDER BY i.connection_id LIMIT $4`, values: [providerId, appClientId, installationId, input.limit + 1,
        input.eventAt === undefined ? null : iso(input.eventAt)], maxRows: input.limit + 1 });
      if (rows.length > input.limit) throw new AppControlError("too_many_installations", 503,
        "OAuth installation routing exceeds its bound", true);
      // A Slack workspace speaks for the one Space that claims it
      // (claimSlackWorkspace), and only for what Slack dates from that claim on:
      // another Space's binding, however current, and an event from before an
      // uninstall get nothing. Only a configured connection is delivered to.
      return rows.filter(row => row.owned === true && row.status === "configured").map(row => ({ connectionId: String(row.connection_id), spaceId: String(row.space_id),
        credentialVersion: Number(row.credential_version),
        grantGeneration: row.grant_generation === null ? null : String(row.grant_generation) }));
    });
  }

  /** An authenticated Vercel scope may have several independently restricted installations. */
  async vercelEventConnections(input: { requestId: string; appClientId: string; eventScopeId: string; limit: number }) {
    const appClientId = text(input.appClientId, "appClientId", 256);
    const scope = text(input.eventScopeId, "eventScopeId", 128);
    if (!/^(team|user)_[A-Za-z0-9_-]{1,80}$/u.test(scope) || !Number.isSafeInteger(input.limit) ||
        input.limit < 1 || input.limit > 100) throw new AppControlError("invalid_app_request", 400, "Invalid Vercel event route");
    return this.database.transaction({ requestId: text(input.requestId, "requestId", 200),
      operation: "app.vercel-event-connections", statement: "single_read" }, async (tx) => {
      const rows = await tx.query<QueryResultRow>({ name: "app_vercel_event_connections_v1", text: `SELECT
        i.connection_id,i.space_id,i.installation_id,i.credential_version
        FROM data.app_connector_oauth_installations i
        JOIN data.app_connector_connections c ON c.connection_id=i.connection_id AND c.space_id=i.space_id
          AND c.provider_id=i.provider_id AND c.status='configured'
        JOIN data.app_connector_credentials k ON k.connection_id=i.connection_id AND k.space_id=i.space_id
          AND k.version=i.credential_version
        WHERE i.provider_id='vercel' AND i.app_client_id=$1 AND i.event_scope_id=$2
          AND NOT EXISTS (SELECT 1 FROM data.space_deletions d WHERE d.space_id=i.space_id)
        ORDER BY i.connection_id LIMIT $3`, values: [appClientId, scope, input.limit + 1], maxRows: input.limit + 1 });
      if (rows.length > input.limit) throw new AppControlError("too_many_installations", 503,
        "Vercel installation routing exceeds its bound", true);
      return rows.map(row => ({ connectionId: String(row.connection_id), spaceId: String(row.space_id),
        installationId: String(row.installation_id), credentialVersion: Number(row.credential_version) }));
    });
  }

  /** Only a verified app removal/transfer delivery retires this exact current installation. */
  async retireVercelInstallation(input: { requestId: string; appClientId: string; installationId: string;
    eventScopeId: string; at: string; limit: number }): Promise<number> {
    const bound = boundedRetirement(input, /^icfg_[A-Za-z0-9]{1,80}$/u, "Invalid Vercel retirement");
    const scope = text(input.eventScopeId, "eventScopeId", 128);
    if (!/^(team|user)_[A-Za-z0-9_-]{1,80}$/u.test(scope)) {
      throw new AppControlError("invalid_app_request", 400, "Invalid Vercel retirement");
    }
    const { requestId, appClientId, installationId, at } = bound;
    return this.database.transaction({ requestId,
      operation: "app.vercel-installation-retire" }, async tx => {
      const rows = await tx.query<QueryResultRow>({ name: "app_vercel_retirement_lock_v1", text: `SELECT i.connection_id
        FROM data.app_connector_oauth_installations i
        JOIN data.app_connector_connections c ON c.connection_id=i.connection_id AND c.space_id=i.space_id
          AND c.provider_id=i.provider_id AND c.status='configured'
        JOIN data.app_connector_credentials k ON k.connection_id=i.connection_id AND k.space_id=i.space_id
          AND k.version=i.credential_version
        WHERE i.provider_id='vercel' AND i.app_client_id=$1 AND i.installation_id=$2 AND i.event_scope_id=$3
          AND NOT EXISTS (SELECT 1 FROM data.space_deletions d WHERE d.space_id=i.space_id)
        ORDER BY i.connection_id LIMIT $4 FOR UPDATE OF c,k,i`,
      values: [appClientId, installationId, scope, input.limit + 1], maxRows: input.limit + 1 });
      if (rows.length > input.limit) throw new AppControlError("too_many_installations", 503,
        "Vercel retirement exceeds its bound", true);
      if (!rows.length) return 0;
      const ids = rows.map(row => String(row.connection_id));
      // Retain encrypted credential evidence (including manually supplied fields)
      // until the administrator reconnects. Disconnected grants cannot execute.
      await tx.query({ name: "app_vercel_retirement_state_v1", text: `UPDATE data.app_connector_connections
        SET status='disconnected',version=version+1,updated_at=$2 WHERE connection_id=ANY($1::text[])`, values: [ids, at], maxRows: 0 });
      await tx.query({ name: "app_vercel_retirement_binding_v1", text: `DELETE FROM
        data.app_connector_oauth_installations WHERE connection_id=ANY($1::text[])`, values: [ids], maxRows: 0 });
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
    const eventAt = iso(input.eventAt);
    const { requestId, appClientId, installationId, at } = boundedRetirement(input, /^[A-Za-z0-9_-]{1,128}$/u, "Invalid Slack retirement");
    return this.database.transaction({ requestId,
      operation: "app.slack-workspace-retire" }, async tx => {
      await tx.query({ name: "slack_workspace_lock_v1", text: "SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
        values: [`slack:${appClientId}:${installationId}`], maxRows: 1 });
      // Only an uninstall takes the bot out of the workspace's channels, so only
      // it frees the workspace for another Space (claimSlackWorkspace); a
      // revoked token disconnects its bindings and keeps the claim.
      if (input.uninstalled) {
        await tx.query({ name: "app_slack_claim_release_v1", text: `DELETE FROM data.app_slack_workspace_claims
          WHERE app_client_id=$1 AND installation_id=$2 AND claimed_at<$3`, values: [appClientId, installationId, eventAt], maxRows: 0 });
      }
      const rows = await tx.query<QueryResultRow>({ name: "app_slack_retirement_lock_v1", text: `SELECT i.connection_id
        FROM data.app_connector_oauth_installations i
        JOIN data.app_connector_connections c ON c.connection_id=i.connection_id AND c.space_id=i.space_id
          AND c.provider_id=i.provider_id
        WHERE i.provider_id='slack' AND i.app_client_id=$1 AND i.installation_id=$2 AND i.updated_at<$4
        ORDER BY i.connection_id LIMIT $3 FOR UPDATE OF c,i`,
      values: [appClientId, installationId, input.limit + 1, eventAt], maxRows: input.limit + 1 });
      if (rows.length > input.limit) throw new AppControlError("too_many_installations", 503,
        "Slack retirement exceeds its bound", true);
      if (!rows.length) return 0;
      const ids = rows.map(row => String(row.connection_id));
      await tx.query({ name: "app_slack_retirement_state_v1", text: `UPDATE data.app_connector_connections
        SET status='disconnected',version=version+1,updated_at=$2 WHERE connection_id=ANY($1::text[])
          AND status<>'disconnected'`, values: [ids, at], maxRows: 0 });
      await tx.query({ name: "app_slack_retirement_binding_v1", text: `DELETE FROM
        data.app_connector_oauth_installations WHERE connection_id=ANY($1::text[])`, values: [ids], maxRows: 0 });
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
      await tx.query({ name: "app_space_connection_v1", text: `INSERT INTO data.app_connector_connections
        (connection_id,space_id,provider_id,provider_name,status,auth_mode,scopes_json,secret_refs_json,
         capabilities_json,channel_ids_json,created_by,search_rank_sequence,version,created_at,updated_at)
        VALUES ($1,$2,$3,$4,'configured',$5,'[]','[]','[]','[]',$6,$7,1,now(),now())
        ON CONFLICT (connection_id) DO NOTHING`,
      values: [connectionId, spaceId, SPACE_CONNECTOR.id, SPACE_CONNECTOR.name,
        SPACE_CONNECTOR.auth.type, actorUserId, `builtin:${connectionId}`], maxRows: 0 });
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
    const roomProvider = input.teamsBinding ? "teams" : input.telegramBinding ? "telegram" : input.feishuBinding ? "feishu" : "googlechat";
    if (chat && (binding || [input.googleChatBinding, input.feishuBinding, input.telegramBinding, input.teamsBinding].filter(Boolean).length > 1 || !connectionId.endsWith(`:${roomProvider}`) || chat.appIdentity.length > 600 ||
        !(roomProvider === "teams" ? /^room-[a-f0-9]{64}$/u : roomProvider === "telegram" ? /^-[1-9][0-9]{0,15}$/u : roomProvider === "feishu" ? /^[A-Za-z0-9_-]{1,64}\/oc_[A-Za-z0-9]{4,64}$/u : /^spaces\/[A-Za-z0-9_-]{1,128}$/u).test(chat.chatSpace) || (roomProvider === "telegram" && !Number.isSafeInteger(Number(chat.chatSpace))) ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(chat.grantGeneration))) {
      throw new AppControlError("invalid_app_request", 400, "Invalid bot room route grant");
    }
    const wecom = input.wecomBinding;
    if (wecom && (chat || binding || !connectionId.endsWith(":wecom") || !/^wecom\|(?:ww|wx)[A-Za-z0-9]{8,64}\|[a-f0-9]{64}$/u.test(wecom.appIdentity) ||
        !/^[a-f0-9]{64}$/u.test(wecom.companyDigest) || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(wecom.grantGeneration))) {
      throw new AppControlError("invalid_app_request", 400, "Invalid WeCom company route grant");
    }
    const bounded = binding?.providerId === "sentry" || binding?.providerId === "stripe" || !!chat || !!wecom;
    if (binding?.providerId === "stripe" && !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(binding.grantGeneration ?? "")) {
      throw new AppControlError("invalid_app_request", 400, "Stripe route requires its grant generation");
    }
    if (binding?.providerId === "vercel" && (!Number.isSafeInteger(binding.credentialVersion) || binding.credentialVersion! < 1)) {
      throw new AppControlError("invalid_app_request", 400, "Vercel route requires its credential version");
    }
    if (binding?.providerId === "sentry" && (!Number.isSafeInteger(binding.credentialVersion) || binding.credentialVersion! < 1 ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(binding.grantGeneration ?? ""))) {
      throw new AppControlError("invalid_app_request", 400, "Sentry route requires its current grant generation and version");
    }
    const roomBindingSql = (provider: string, extraJoin = "", extraWhere = "") =>
      `($12='${provider}' AND EXISTS (SELECT 1 FROM data.app_${provider}_room_bindings g${extraJoin}
        WHERE g.connection_id=c.connection_id AND g.space_id=c.space_id AND c.provider_id='${provider}'
          AND g.active AND g.app_identity=$9 AND g.chat_space=$10 AND g.grant_generation=$11::uuid
          AND g.connection_generation=c.search_rank_sequence${extraWhere}
          AND NOT EXISTS (SELECT 1 FROM data.app_connector_credentials v WHERE v.connection_id=c.connection_id)))`;
    return this.database.transaction({ requestId: text(input.requestId, "requestId", 200),
      operation: "app.connector-event-routes", statement: "single_read" }, async (tx) => {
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
        ORDER BY r.channel_id LIMIT $3`, values: [connectionId, sourceRef, bounded ? limit + 1 : limit, binding?.providerId ?? null,
          binding?.appClientId ?? null, binding?.installationId ?? null, binding?.credentialVersion ?? null,
          binding?.grantGeneration ?? null, chat?.appIdentity ?? null, chat?.chatSpace ?? null,
          chat?.grantGeneration ?? null, roomProvider, wecom?.appIdentity ?? null, wecom?.companyDigest ?? null, wecom?.grantGeneration ?? null,
          binding?.eventAt === undefined ? null : iso(binding.eventAt), input.originChannelId ?? null], maxRows: bounded ? limit + 1 : limit });
      if (bounded && rows.length > limit) throw new AppControlError("too_many_routes", 503,
        chat ? "Google Chat event routing exceeds its bound" : "Sentry event routing exceeds its bound", true);
      return rows.map((row) => ({ spaceId: String(row.space_id), channelId: String(row.channel_id),
        authorityRootUserId: String(row.created_by),
        /** The Space's settings, its language among them: a notification is written in it. */
        spaceMetadata: (row.space_metadata_json ?? {}) as Record<string, unknown>,
        features: Array.isArray(row.features_json) ? (row.features_json as unknown[]).map(String) : [] }));
    });
  }

  /** Bounded list of active Space live-source subscriptions on this shard for minute-pass wake flushing. */
  async listSpaceFeedRoutes(input: {
    requestId: string;
    sourceRefs: readonly string[];
    limit: number;
  }): Promise<Array<{ spaceId: string; channelId: string; sourceRef: string; authorityRootUserId: string; features: string[] }>> {
    const sourceRefs = [...new Set(input.sourceRefs.map((ref) => ref.trim().toLowerCase()).filter(Boolean))];
    if (sourceRefs.length === 0) return [];
    const limit = Math.max(1, Math.min(200, Math.trunc(input.limit) || 50));
    return this.database.transaction({ requestId: text(input.requestId, "requestId", 200),
      operation: "app.space-feed-routes", statement: "single_read" }, async (tx) => {
      const rows = await tx.query<QueryResultRow>({
        name: "app_space_feed_routes_v1",
        text: `SELECT r.space_id, r.channel_id, lower(r.source_ref) AS source_ref, r.created_by, r.features_json
          FROM data.app_source_relations r
          JOIN data.app_connector_connections c
            ON c.connection_id = r.connection_id AND c.space_id = r.space_id
          JOIN data.channels channel
            ON channel.channel_id = r.channel_id AND channel.space_id = r.space_id
          WHERE c.provider_id = $1
            AND ${LIVE_SOURCE_RELATION_SQL}
            AND r.source_kind = 'repository'
            AND lower(r.source_ref) = ANY($2::text[])
          ORDER BY r.updated_at DESC, r.channel_id
          LIMIT $3`,
        values: [SPACE_CONNECTOR.id, sourceRefs, limit],
        maxRows: limit,
      });
      return rows.map((row) => ({
        spaceId: String(row.space_id),
        channelId: String(row.channel_id),
        sourceRef: String(row.source_ref),
        authorityRootUserId: String(row.created_by),
        features: Array.isArray(row.features_json) ? (row.features_json as unknown[]).map(String) : [],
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
    const at = iso(input.at);
    const requestDigest = await digest({ ...input, at: undefined });
    return this.applyCommand(actorUserId, commandId, "app.connection.upsert", requestDigest, at,
      async (tx) => {
        await requireSpace(tx, spaceId, actorUserId, true);
        const id = `${spaceId}:${providerId}`;
        const rows = await tx.query<QueryResultRow>({ name: "app_connection_lock_v1", text: `SELECT *
          FROM data.app_connector_connections WHERE connection_id=$1 FOR UPDATE`, values: [id], maxRows: 1 });
        const current = rows[0];
        if (body.initializeOnly !== undefined && typeof body.initializeOnly !== "boolean") {
          throw new AppControlError("invalid_app_request", 400, "initializeOnly is invalid");
        }
        if (body.initializeOnly === true && current) {
          return { connection: await connection(tx, current), reused: false };
        }
        const status = body.status === undefined ? String(current?.status ?? "configured") : body.status;
        if (status !== "configured" && status !== "disconnected" && status !== "error") {
          throw new AppControlError("invalid_app_request", 400, "status is invalid");
        }
        const authMode = body.authMode === undefined ? String(current?.auth_mode ?? input.provider.authMode) : body.authMode;
        if (authMode !== input.provider.authMode) throw new AppControlError(
          "invalid_app_request", 400, `authMode must be ${input.provider.authMode}`);
        const scopes = array(body.scopes, "scopes", (current?.scopes_json as string[] | undefined) ?? []);
        if (scopes.some((item) => !input.provider.scopes.includes(item))) throw new AppControlError(
          "invalid_app_request", 400, "Unsupported connector scope");
        const secretRefs = array(body.secretRefs, "secretRefs",
          (current?.secret_refs_json as string[] | undefined) ?? []);
        if (secretRefs.some((item) => !input.provider.secretRefs.includes(item))) throw new AppControlError(
          "invalid_app_request", 400, "Unsupported connector secret ref");
        const derived = input.provider.capabilities.filter((capability) =>
          capability.scopes.every((scope) => scopes.includes(scope))).map((capability) => capability.id);
        const capabilities = array(body.capabilities, "capabilities",
          (current?.capabilities_json as string[] | undefined) ?? derived);
        if (capabilities.some((item) => !input.provider.capabilities.some((allowed) => allowed.id === item))) {
          throw new AppControlError("invalid_app_request", 400, "Unsupported connector capability");
        }
        const channelIds: string[] = [];
        // `connectedAccount` is the Check's own record of the account reached: a save keeps it, never sets it.
        const stored = (current?.metadata_json as Record<string, unknown> | undefined) ?? {};
        const { connectedAccount: _sent, ...sent } = body.metadata === undefined ? stored : object(body.metadata, "metadata");
        const metadata = appendMetadataLists({ ...sent,
          ...(typeof stored.connectedAccount === "string" ? { connectedAccount: stored.connectedAccount } : {}) }, body.metadataAppend);
        if (Object.keys(metadata).some((key) => key !== "connectedAccount" && !input.provider.metadataFields.includes(key))) {
          throw new AppControlError("invalid_app_request", 400,
            "Connector metadata contains an unsupported field");
        }
        // A connection belongs to the Space; Agents reach it through their
        // registration's approved resources, never through a bound Agent.
        if (body.agentId !== undefined && body.agentId !== null) throw new AppControlError(
          "invalid_app_request", 400, "Connector connections are not bound to an Agent");
        const version = Number(current?.version ?? 0) + 1;
        if (providerId === "stripe" && status === "disconnected") {
          await tx.query({ name: "stripe_disconnect_accounts_v1", text: "DELETE FROM data.app_stripe_account_grants WHERE connection_id=$1", values: [id], maxRows: 0 });
        }
        if (providerId === "wecom" && status === "disconnected") {
          await tx.query({ name: "wecom_disconnect_installation_v1", text: "DELETE FROM data.app_wecom_installations WHERE connection_id=$1", values: [id], maxRows: 0 });
          await tx.query({ name: "wecom_disconnect_attempt_v1", text: "DELETE FROM data.app_wecom_install_attempts WHERE connection_id=$1", values: [id], maxRows: 0 });
        }
        const error = status === "error" && typeof body.error === "string" ? body.error.slice(0, 240) : null;
        if (current) await tx.query({ name: "app_connection_update_v2", text: `UPDATE
          data.app_connector_connections SET provider_name=$1,status=$2,auth_mode=$3,scopes_json=$4::jsonb,
          secret_refs_json=$5::jsonb,capabilities_json=$6::jsonb,channel_ids_json=$7::jsonb,
          agent_id=NULL,metadata_json=$8::jsonb,version=$9,updated_at=$10,error=$11
          WHERE connection_id=$12 AND version=$13`, values: [input.provider.name, status, authMode,
          JSON.stringify(scopes), JSON.stringify(secretRefs), JSON.stringify(capabilities), JSON.stringify(channelIds),
          JSON.stringify(metadata), version, at, error, id, current.version], maxRows: 0 });
        else await tx.query({ name: "app_connection_insert_v1", text: `INSERT INTO
          data.app_connector_connections (connection_id,space_id,provider_id,provider_name,status,auth_mode,
          scopes_json,secret_refs_json,capabilities_json,channel_ids_json,agent_id,created_by,metadata_json,
          search_rank_sequence,version,created_at,updated_at,last_checked_at,error)
          VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9::jsonb,$10::jsonb,$11,$12,$13::jsonb,
            $14,1,$15,$15,NULL,$16)`, values: [id, spaceId, providerId, input.provider.name, status,
          authMode, JSON.stringify(scopes), JSON.stringify(secretRefs), JSON.stringify(capabilities),
          JSON.stringify(channelIds), null, actorUserId, JSON.stringify(metadata),
          `app-connection:${at}:${commandId}`, at, error], maxRows: 0 });
        const updated = await tx.query<QueryResultRow>({ name: "app_connection_updated_v1",
          text: "SELECT * FROM data.app_connector_connections WHERE connection_id=$1 LIMIT 1",
          values: [id], maxRows: 1 });
        return { connection: await connection(tx, updated[0]!), reused: false,
          ...githubInstallationsTouched(providerId, current, updated[0]) };
      });
  }

  async command(input: Record<string, unknown>, kind: "delete" | "check" | "put-relation" |
    "remove-relation" | "record-execution" | "finalize-execution") {
    const commandId = text(input.commandId, "commandId", 200);
    const actor = appPrincipal(input);
    const at = iso(typeof input.at === "string" ? input.at : new Date().toISOString());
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
    const rows = await tx.query<QueryResultRow>({ name: "app_connection_delete_lock_v1", text: `SELECT *
      FROM data.app_connector_connections WHERE space_id=$1 AND provider_id=$2 FOR UPDATE`,
    values: [spaceId, providerId], maxRows: 1 });
    if (!rows[0]) throw new AppControlError("app_connection_not_found", 404, "App connection not found");
    await tx.query({ name: "app_relation_delete_connection_v1",
      text: "DELETE FROM data.app_source_relations WHERE connection_id=$1",
      values: [rows[0].connection_id], maxRows: 0 });
    await tx.query({ name: "app_credential_delete_connection_v1",
      text: "DELETE FROM data.app_connector_credentials WHERE connection_id=$1",
      values: [rows[0].connection_id], maxRows: 0 });
    await tx.query({ name: "app_action_request_delete_connection_v1",
      text: "DELETE FROM data.app_connector_action_requests WHERE connection_id=$1",
      values: [rows[0].connection_id], maxRows: 0 });
    await tx.query({ name: "app_connection_delete_v1", text: `DELETE FROM data.app_connector_connections
      WHERE connection_id=$1 AND version=$2`, values: [rows[0].connection_id, rows[0].version], maxRows: 0 });
    return { ok: true, reused: false };
  }

  private async checkConnection(tx: DatabaseTransaction, input: Record<string, unknown>, actor: AppPrincipal, at: string) {
    if (actor.kind !== "user") throw new AppControlError("forbidden", 403, "only users manage connections");
    const connectionId = text(input.connectionId, "connectionId", 300);
    const rows = await tx.query<QueryResultRow>({ name: "app_connection_check_lock_v1", text: `SELECT *
      FROM data.app_connector_connections WHERE connection_id=$1 FOR UPDATE`, values: [connectionId], maxRows: 1 });
    if (!rows[0]) throw new AppControlError("app_connection_not_found", 404, "App connection not found");
    await requireSpace(tx, String(rows[0].space_id), actor.id, true);
    const expected = Number(input.expectedVersion);
    if (!Number.isSafeInteger(expected) || Number(rows[0].version) !== expected) throw new AppControlError(
      "version_conflict", 409, "App connection changed during provider check", true);
    const ok = input.ok === true;
    const message = text(input.message, "message", 240);
    // A passed check names the account it reached, or none; a failed one keeps the last name it had.
    const account = ok && typeof input.account === "string" && input.account.trim()
      ? text(input.account.trim(), "account", 200) : null;
    await tx.query({ name: "app_connection_check_v2", text: `UPDATE data.app_connector_connections SET
      status=$1,error=$2,last_checked_at=$3,updated_at=$3,version=version+1,
      metadata_json=CASE WHEN NOT $6::boolean THEN metadata_json
        WHEN $7::text IS NOT NULL THEN COALESCE(metadata_json,'{}'::jsonb)||jsonb_build_object('connectedAccount',$7::text)
        WHEN metadata_json IS NULL THEN NULL ELSE metadata_json-'connectedAccount' END
      WHERE connection_id=$4 AND version=$5`, values: [ok ? "configured" : "error", ok ? null : message,
      at, connectionId, expected, ok, account], maxRows: 0 });
    const updated = await tx.query<QueryResultRow>({ name: "app_connection_checked_v1",
      text: "SELECT * FROM data.app_connector_connections WHERE connection_id=$1 LIMIT 1",
      values: [connectionId], maxRows: 1 });
    return { ok, connection: await connection(tx, updated[0]!), checkedAt: at, message, reused: false };
  }

  private async putRelation(tx: DatabaseTransaction, input: Record<string, unknown>, actor: AppPrincipal, at: string) {
    const connectionId = text(input.connectionId, "connectionId", 300);
    const channelId = text(input.channelId, "channelId", 300);
    const sourceKind = text(input.sourceKind, "sourceKind", 80);
    if (sourceKind !== "repository" && sourceKind !== "issue" && sourceKind !== "workflow_run") throw new AppControlError(
      "invalid_app_request", 400, "sourceKind is invalid");
    const sourceRef = text(input.sourceRef, "sourceRef", 300);
    const features = array(input.features, "features");
    const rows = await tx.query<QueryResultRow>({ name: "app_relation_connection_v1", text: `SELECT *
      FROM data.app_connector_connections WHERE connection_id=$1 LIMIT 1`, values: [connectionId], maxRows: 1 });
    const current = rows[0];
    if (!current || current.status !== "configured") throw new AppControlError(
      "app_connection_not_found", 404, "Configured app connection not found");
    const authorized = await appChannelCapability(tx, channelId, actor, "app_new_work");
    if (authorized.spaceId !== current.space_id) throw new AppControlError("channel_not_found", 404, "Channel not found");
    // Imported subscriptions keep their opaque identity when subscribed again.
    // Keep the Channel -> relation lock order used by subscription removal.
    const existing = await tx.query<QueryResultRow>({ name: "app_relation_lock_v2", text: `SELECT *
      FROM data.app_source_relations WHERE connection_id=$1 AND channel_id=$2
        AND source_kind=$3 AND source_ref=$4 FOR UPDATE`,
    values: [connectionId, channelId, sourceKind, sourceRef], maxRows: 1 });
    const relationId = existing[0] ? String(existing[0].relation_id)
      : `${connectionId}:${channelId}:${sourceKind}:${sourceRef}`;
    if (relationId.length > 300) throw new AppControlError("invalid_app_request", 400, "relation identity is too large");
    const preservedSubscribers = (sourceKind === "issue" || sourceKind === "workflow_run") &&
      Array.isArray(existing[0]?.features_json)
      ? (existing[0]!.features_json as unknown[]).filter((item): item is string =>
        typeof item === "string" && item.startsWith("subscriber:"))
      : [];
    const mergedFeatures = preservedSubscribers.length > 0
      ? Array.from(new Set([...features, ...preservedSubscribers])).sort().slice(0, 200)
      : features;
    const version = Number(existing[0]?.version ?? 0) + 1;
    await tx.query({ name: "app_relation_upsert_v1", text: `INSERT INTO data.app_source_relations
      (relation_id,connection_id,space_id,channel_id,source_kind,source_ref,features_json,version,
       created_by,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11)
      ON CONFLICT (relation_id) DO UPDATE SET features_json=EXCLUDED.features_json,
        version=data.app_source_relations.version+1,updated_at=EXCLUDED.updated_at`, values: [relationId,
      connectionId, current.space_id, channelId, sourceKind, sourceRef, JSON.stringify(mergedFeatures), version,
      existing[0]?.created_by ?? actor.id, existing[0]?.created_at ?? at, at], maxRows: 0 });
    const updated = await tx.query<QueryResultRow>({ name: "app_relation_updated_v1",
      text: "SELECT * FROM data.app_source_relations WHERE relation_id=$1 LIMIT 1",
      values: [relationId], maxRows: 1 });
    return { relation: relation(updated[0]!), reused: false,
      ...githubInstallationsTouched(String(current.provider_id), current) };
  }

  private async removeRelation(tx: DatabaseTransaction, input: Record<string, unknown>, actor: AppPrincipal) {
    const relationId = text(input.relationId, "relationId", 300);
    const target = await tx.query<QueryResultRow>({ name: "app_relation_remove_target_v1",text:
      "SELECT channel_id FROM data.app_source_relations WHERE relation_id=$1",values: [relationId],maxRows: 1 });
    if (!target[0]) throw new AppControlError("source_relation_not_found",404,"Source relation not found");
    // Subscription writers share Channel -> relation order with guarded message effects.
    await appChannelCapability(tx,String(target[0].channel_id),actor,"app_terminalize");
    const rows = await tx.query<QueryResultRow>({ name: "app_relation_remove_lock_v1", text: `SELECT *
      FROM data.app_source_relations WHERE relation_id=$1 FOR UPDATE`, values: [relationId], maxRows: 1 });
    if (!rows[0]) throw new AppControlError("source_relation_not_found", 404, "Source relation not found");
    if (rows[0].channel_id!==target[0].channel_id) throw new AppControlError("source_relation_changed",409,"Source relation changed");
    await tx.query({ name: "app_relation_remove_v1", text: `DELETE FROM data.app_source_relations
      WHERE relation_id=$1 AND version=$2`, values: [relationId, rows[0].version], maxRows: 0 });
    return { ok: true, reused: false };
  }

  private async recordExecution(tx: DatabaseTransaction, input: Record<string, unknown>, actor: AppPrincipal, at: string) {
    const executionId = text(input.executionId, "executionId", 300);
    const connectionId = text(input.connectionId, "connectionId", 300);
    const channelId = text(input.channelId, "channelId", 300);
    const rows = await tx.query<QueryResultRow>({ name: "app_execution_connection_v1", text: `SELECT *
      FROM data.app_connector_connections WHERE connection_id=$1 LIMIT 1`, values: [connectionId], maxRows: 1 });
    if (!rows[0]) throw new AppControlError("app_connection_not_found", 404, "App connection not found");
    const authorized = await appChannelCapability(tx, channelId, actor, "app_new_work");
    if (authorized.spaceId !== rows[0].space_id) throw new AppControlError("channel_not_found", 404, "Channel not found");
    const exists = await tx.query({ name: "app_execution_exists_v1", text: `SELECT execution_id
      FROM data.app_connector_executions WHERE execution_id=$1 LIMIT 1`, values: [executionId], maxRows: 1 });
    if (exists[0]) throw new AppControlError("execution_exists", 409, "App execution already exists");
    await tx.query({ name: "app_execution_record_v3", text: `INSERT INTO data.app_connector_executions
      (execution_id,space_id,channel_id,message_id,provider_id,provider_name,action_id,action_label,
       status,dispatch_state,reason,connection_id,result_channel_id,result_summary,requested_by,
       requested_by_label,retry_command,result_visibility,requested_by_agent,requested_by_harness,version,created_at,updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'queued','pending',NULL,$9,NULL,NULL,$10,$11,$13,$14,$15,$16,1,$12,$12)`, values: [
      executionId, rows[0].space_id, channelId, text(input.messageId, "messageId", 300),
      rows[0].provider_id, rows[0].provider_name,
      input.actionId === undefined ? null : text(input.actionId, "actionId", 100),
      input.actionLabel === undefined ? null : text(input.actionLabel, "actionLabel", 120),
      connectionId, actor.id,
      input.requestedByLabel === undefined ? null : text(input.requestedByLabel, "requestedByLabel", 120), at,
      input.retryCommand === undefined ? null : text(input.retryCommand, "retryCommand", 4000),
      input.resultVisibility === undefined ? null : visibility(input.resultVisibility),
      input.requestedByAgent === undefined ? null : text(input.requestedByAgent, "requestedByAgent", 120),
      input.requestedByAgentHarness === undefined ? null : text(input.requestedByAgentHarness, "requestedByAgentHarness", 80)],
    maxRows: 0 });
    const created = await tx.query<QueryResultRow>({ name: "app_execution_recorded_v1",
      text: "SELECT * FROM data.app_connector_executions WHERE execution_id=$1 LIMIT 1",
      values: [executionId], maxRows: 1 });
    return { execution: execution(created[0]!), reused: false };
  }

  private async finalizeExecution(tx: DatabaseTransaction, input: Record<string, unknown>, actor: AppPrincipal, at: string) {
    const executionId = text(input.executionId, "executionId", 300);
    const rows = await tx.query<QueryResultRow>({ name: "app_execution_finalize_lock_v1", text: `SELECT *
      FROM data.app_connector_executions WHERE execution_id=$1 FOR UPDATE`, values: [executionId], maxRows: 1 });
    const current = rows[0];
    if (!current) throw new AppControlError("execution_not_found", 404, "App execution not found");
    await appChannelCapability(tx, String(current.channel_id), actor, "app_terminalize");
    const expected = Number(input.expectedVersion);
    if (!Number.isSafeInteger(expected) || Number(current.version) !== expected || current.dispatch_state !== "pending") {
      throw new AppControlError("version_conflict", 409, "App execution changed during provider I/O", true);
    }
    const status = text(input.status, "status", 80);
    if (!new Set(["completed", "failed", "blocked", "planned"]).has(status)) throw new AppControlError(
      "invalid_app_request", 400, "terminal execution status is invalid");
    const reason = input.reason === undefined ? null : text(input.reason, "reason", 500);
    const summary = input.resultSummary === undefined ? null : text(input.resultSummary, "resultSummary", 1000);
    const resultChannelId = input.resultChannelId === undefined ? null
      : text(input.resultChannelId, "resultChannelId", 300);
    const remedy = input.remedy === undefined ? null : text(input.remedy, "remedy", 120);
    if (remedy !== null && !/^(reconnect|credential:[A-Za-z0-9_]{1,80})$/u.test(remedy)) {
      throw new AppControlError("invalid_app_request", 400, "execution remedy is invalid");
    }
    await tx.query({ name: "app_execution_finalize_v2", text: `UPDATE data.app_connector_executions SET
      status=$1,reason=$2,result_channel_id=$3,result_summary=$4,remedy=$8,dispatch_state='terminal',
      version=version+1,updated_at=$5 WHERE execution_id=$6 AND version=$7 AND dispatch_state='pending'`,
    values: [status, reason, resultChannelId, summary, at, executionId, expected, remedy], maxRows: 0 });
    const updated = await tx.query<QueryResultRow>({ name: "app_execution_finalized_v1",
      text: "SELECT * FROM data.app_connector_executions WHERE execution_id=$1 LIMIT 1",
      values: [executionId], maxRows: 1 });
    return { execution: execution(updated[0]!), reused: false };
  }
}
