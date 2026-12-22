import { normalizeSentryPublicIntegrationScopes, sha256Hex, utf8ByteLength } from "@xmatrix/protocol";
import type { QueryResultRow } from "pg";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { AppControlError, SLACK_WORKSPACE_HELD_SQL, SLACK_WORKSPACE_OWNED_SQL, SLACK_WORKSPACE_TAKEN } from "./app-control-shared.js";
import { requireCredentialAdmin as requireSpaceAdmin } from "./app-credential-admin.js";
import { appRequestText as text } from "./app-request-text.js";
import {
  advisoryXactLock,
  assertConnectorSnapshotMatch,
  assertUncachedAuthority,
  CONNECTOR_UUID_RE,
  decryptJsonSecret,
  encryptJsonSecret,
  lockConnectorSnapshot,
} from "./connector-control-shared.js";
import { runControlCommand } from "./control-command.js";
import { requireRow } from "./control-error.js";
import { lockDiscordInstallation } from "./discord-installation-lifecycle.js";
import { reconcileGmailRoutingCredentials } from "./gmail-routing-credential-update.js";
import { resourcePages } from "./resource-pages.js";
import { compact } from "./row-codec.js";
import { beginSentryAttempt, consumeSentryAttempt, lockSentryAttempt, retireSentryAttempt } from "./sentry-installation-lifecycle.js";

const MAX_FIELDS = 16;
const MAX_VALUE_BYTES = 8 * 1024;
const LIST_VALUE_BYTES: Readonly<Record<string, number>> = {
  "cloudflare:logins": 256 * 1024, "gmail:mailboxes": 256 * 1024, "x:accounts": 256 * 1024,
};
const FIELD_NAME = /^[A-Za-z][A-Za-z0-9]{0,63}$/u;
const ENVELOPE_REF = "credentials";
const OAUTH_COMPLETION_REPLAY_KIND = "connector.oauth.complete";
const OAUTH_COMPLETION_REPLAY_TTL_MS = 15 * 60_000;
const envelopeOwner = (connectionId: string) => `app-connection:${connectionId}`;
const oauthCompletionCommandId = (providerId: string, nonce: string) => `connector-oauth-complete:${providerId}:${nonce}`;
const oauthCompletionDigest = (providerId: string, actorUserId: string, nonce: string) =>
  sha256Hex(JSON.stringify([providerId, actorUserId, nonce]));

/** The largest value a connection may store in one credential field. */
export function appCredentialValueLimit(providerId: string, field: string): number {
  return LIST_VALUE_BYTES[`${providerId.toLowerCase()}:${field}`] ?? MAX_VALUE_BYTES;
}

export interface AppCredentialFieldPolicy {
  allowed: readonly string[];
  generated?: readonly string[];
}

export interface AppOAuthInstallation {
  appClientId: string;
  installationId: string;
  eventScopeId?: string;
  discordAuthorizedAt?: string;
}

export interface ResolvedAppCredentials {
  connectionId: string;
  spaceId: string;
  providerId: string;
  status: string;
  createdBy: string;
  version: number;
  connectionVersion: number;
  connectionGeneration: string;
  values: Record<string, string>;
  oauthGrant?: { grantGeneration: string | null; workspaceShared: boolean };
}

const ADMIN_ACCESS_CTE = `admin_access AS (
  SELECT 1 AS authorized FROM data.space_members
  WHERE space_id=$1 AND user_id=$2 AND role IN ('owner','admin')
    AND NOT EXISTS (SELECT 1 FROM data.space_deletions d WHERE d.space_id=$1)
  LIMIT 1
)`;

const CREDENTIAL_RESOLVE_SELECT = `SELECT k.*,c.status,c.created_by,c.provider_id,c.version AS connection_version,c.search_rank_sequence,
  i.connection_id AS bound_connection_id,i.grant_generation,
  (i.provider_id='slack' AND NOT ${SLACK_WORKSPACE_OWNED_SQL("i")}) AS workspace_shared
  FROM data.app_connector_credentials k
  JOIN data.app_connector_connections c ON c.connection_id=k.connection_id AND c.space_id=k.space_id
  LEFT JOIN data.app_connector_oauth_installations i ON i.connection_id=k.connection_id AND i.space_id=k.space_id
    AND i.provider_id=c.provider_id AND i.credential_version=k.version`;

async function advanceCredentialConnection(tx: DatabaseTransaction, connectionId: string, at: string, installed: boolean) {
  await tx.query({
    name: "app_credential_connection_advance_v2",
    text: `UPDATE data.app_connector_connections
      SET version=version+1,updated_at=GREATEST(created_at,updated_at,$2::timestamptz),
        status=CASE WHEN $3 THEN 'configured' ELSE status END,
        last_checked_at=CASE WHEN $3 THEN $2::timestamptz ELSE last_checked_at END,
        error=CASE WHEN $3 THEN NULL ELSE error END WHERE connection_id=$1`,
    values: [connectionId, new Date(at).toISOString(), installed],
    maxRows: 0,
  });
}

async function decryptValues(material: string, row: QueryResultRow): Promise<Record<string, string>> {
  const parsed = await decryptJsonSecret(
    material, envelopeOwner(String(row.connection_id)), ENVELOPE_REF, Number(row.version), row.encrypted_value_json,
  );
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new AppControlError("credential_corrupt", 409, "Connector credential envelope is invalid");
  }
  return Object.fromEntries(Object.entries(parsed as Record<string, unknown>)
    .filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

async function readInstallationSnapshot(tx: DatabaseTransaction, spaceId: string, providerId = "sentry") {
  const snap = await lockConnectorSnapshot(
    tx, "app_installation_snapshot_connection_v1", "app_installation_snapshot_credentials_v1",
    `${spaceId}:${providerId}`, null,
    () => new AppControlError("app_connection_not_found", 404, "App connection not found"),
  );
  return { connectionVersion: snap.connectionVersion, credentialVersion: snap.credentialVersion, connectionGeneration: snap.generation };
}

/** A Slack workspace speaks for one Space; serialized per workspace before any connection or credential lock. */
export async function claimSlackWorkspace(tx: DatabaseTransaction, installation: AppOAuthInstallation,
  spaceId: string, at: string): Promise<void> {
  await advisoryXactLock(tx, "slack_workspace_lock_v1", `slack:${installation.appClientId}:${installation.installationId}`);
  const [claim] = await tx.query<QueryResultRow>({
    name: "slack_workspace_claim_read_v1",
    text: "SELECT space_id FROM data.app_slack_workspace_claims WHERE app_client_id=$1 AND installation_id=$2 FOR UPDATE",
    values: [installation.appClientId, installation.installationId],
    maxRows: 1,
  });
  const held = claim ? [] : await tx.query<QueryResultRow>({
    name: "slack_workspace_claim_v2",
    text: `SELECT i.connection_id FROM data.app_connector_oauth_installations i
      JOIN data.app_connector_connections c ON ${SLACK_WORKSPACE_HELD_SQL("i", "c", "k")}
      WHERE i.provider_id='slack' AND i.app_client_id=$1 AND i.installation_id=$2 AND i.space_id<>$3
        AND NOT EXISTS (SELECT 1 FROM data.space_deletions d WHERE d.space_id=i.space_id) LIMIT 1`,
    values: [installation.appClientId, installation.installationId, spaceId],
    maxRows: 1,
  });
  if ((claim && (claim.space_id === null || String(claim.space_id) !== spaceId)) || held[0]) {
    throw new AppControlError(SLACK_WORKSPACE_TAKEN, 409,
      "This Slack workspace is already connected to another xMatrix Space; remove the xMatrix app from the Slack workspace to move it");
  }
  await tx.query({
    name: "slack_workspace_claim_write_v1",
    text: `INSERT INTO data.app_slack_workspace_claims (app_client_id,installation_id,space_id,claimed_at) VALUES ($1,$2,$3,$4)
      ON CONFLICT (app_client_id,installation_id) DO UPDATE SET claimed_at=GREATEST(data.app_slack_workspace_claims.claimed_at,EXCLUDED.claimed_at)`,
    values: [installation.appClientId, installation.installationId, spaceId, new Date(at).toISOString()],
    maxRows: 0,
  });
}

export class PostgresAppCredentialRepository {
  constructor(private readonly database: AuthorityDatabase, private readonly material: string) {
    assertUncachedAuthority(database, () => new AppControlError(
      "cached_authority_forbidden", 500, "App credential authority requires uncached PostgreSQL"));
    if (!material) throw new AppControlError("credential_unavailable", 503,
      "Connector credential encryption is not configured");
  }

  async authorizeAdmin(input: { requestId: string; spaceId: string; actorUserId: string }): Promise<void> {
    const spaceId = text(input.spaceId, "spaceId"), userId = text(input.actorUserId, "actorUserId");
    return this.database.transaction({ requestId: text(input.requestId, "requestId", 200),
      operation: "app.credentials.authorize-admin" }, (tx) => requireSpaceAdmin(tx, spaceId, userId));
  }

  /**
   * Verifies live Space admin authority and checks whether this signed OAuth state
   * nonce already completed, in a single lock-free `single_read`.
   */
  async readOAuthCompletionReplay(input: {
    requestId: string; spaceId: string; providerId: string; actorUserId: string; nonce: string;
  }): Promise<{ redirect: string } | null> {
    const spaceId = text(input.spaceId, "spaceId");
    const providerId = text(input.providerId, "providerId", 80).toLowerCase();
    const actorUserId = text(input.actorUserId, "actorUserId");
    const nonce = text(input.nonce, "nonce", 128);
    const commandId = oauthCompletionCommandId(providerId, nonce);
    const digest = await oauthCompletionDigest(providerId, actorUserId, nonce);
    const [row] = await this.database.transaction({
      requestId: text(input.requestId, "requestId", 200),
      operation: "app.credentials.oauth-replay-read",
      statement: "single_read",
    }, (tx) => tx.query<QueryResultRow>({
      name: "app_credential_oauth_replay_read_v1",
      text: `WITH ${ADMIN_ACCESS_CTE}
        SELECT (a.authorized IS NOT NULL) AS is_admin, r.command_kind, r.request_digest, r.result_json
        FROM (SELECT 1) one
        LEFT JOIN admin_access a ON TRUE
        LEFT JOIN control.scoped_control_command_replays r
          ON a.authorized IS NOT NULL
          AND r.scope_kind='space'
          AND r.scope_id=$1
          AND r.command_id=$3
          AND r.expires_at>clock_timestamp()
        LIMIT 1`,
      values: [spaceId, actorUserId, commandId],
      maxRows: 1,
    }));
    if (row?.is_admin !== true) throw new AppControlError("space_not_found", 404, "Space not found");
    if (row.command_kind !== OAUTH_COMPLETION_REPLAY_KIND || row.request_digest !== digest) return null;
    const redirect = (row.result_json as { redirect?: unknown } | null)?.redirect;
    return typeof redirect === "string" && redirect.length > 0 ? { redirect } : null;
  }

  /** Persists an idempotent redirect for a completed OAuth state nonce (admin-gated, 15m TTL). */
  async recordOAuthCompletionReplay(input: {
    requestId: string; spaceId: string; providerId: string; actorUserId: string; nonce: string; redirect: string; at: string;
  }): Promise<void> {
    const spaceId = text(input.spaceId, "spaceId");
    const providerId = text(input.providerId, "providerId", 80).toLowerCase();
    const actorUserId = text(input.actorUserId, "actorUserId");
    const nonce = text(input.nonce, "nonce", 128);
    const redirect = text(input.redirect, "redirect", 2_048);
    const createdAt = new Date(input.at);
    if (!Number.isFinite(createdAt.getTime())) {
      throw new AppControlError("invalid_app_request", 400, "at is invalid");
    }
    const createdIso = createdAt.toISOString();
    const expiresIso = new Date(createdAt.getTime() + OAUTH_COMPLETION_REPLAY_TTL_MS).toISOString();
    const commandId = oauthCompletionCommandId(providerId, nonce);
    const digest = await oauthCompletionDigest(providerId, actorUserId, nonce);
    await runControlCommand(this.database, {
      context: { requestId: text(input.requestId, "requestId", 200), operation: "app.credentials.oauth-replay-write" },
    }, async (tx) => {
      await tx.query({
        name: "app_credential_oauth_replay_write_v1",
        text: `INSERT INTO control.scoped_control_command_replays
          (scope_kind,scope_id,command_id,command_kind,request_digest,result_json,created_at,expires_at)
          SELECT 'space',$1,$2,$3,$4,$5::jsonb,$6::timestamptz,$7::timestamptz
          WHERE EXISTS (
            SELECT 1 FROM data.space_members
            WHERE space_id=$1 AND user_id=$8 AND role IN ('owner','admin')
              AND NOT EXISTS (SELECT 1 FROM data.space_deletions d WHERE d.space_id=$1)
          )
          ON CONFLICT (scope_kind,scope_id,command_id) DO NOTHING`,
        values: [spaceId, commandId, OAUTH_COMPLETION_REPLAY_KIND, digest, JSON.stringify({ redirect }), createdIso, expiresIso, actorUserId],
        maxRows: 0,
      });
    });
  }

  async put(input: { requestId: string; spaceId: string; providerId: string; actorUserId: string;
    fields: Record<string, string | null>; policy: AppCredentialFieldPolicy; at: string;
    oauthInstallation?: AppOAuthInstallation; initialize?: Record<string, string>;
    expectedVersion?: number;
    expectedGrant?: Pick<ResolvedAppCredentials, "version" | "connectionVersion" | "connectionGeneration">;
    expectedInstallationSnapshot?: { connectionVersion: number; credentialVersion: number; connectionGeneration: string };
    verifiedInstallation?: { connectionVersion: number; credentialVersion: number; connectionGeneration: string; attemptId: string };
    asHub?: boolean }) {
    const spaceId = text(input.spaceId, "spaceId");
    const providerId = text(input.providerId, "providerId", 80).toLowerCase();
    const actorUserId = text(input.actorUserId, "actorUserId");
    const entries = Object.entries(input.fields ?? {});
    if (entries.length === 0 || entries.length > MAX_FIELDS) {
      throw new AppControlError("invalid_app_request", 400, "fields is invalid");
    }
    for (const [name, value] of [...entries, ...Object.entries(input.initialize ?? {})]) {
      if (!FIELD_NAME.test(name) || !input.policy.allowed.includes(name)) {
        throw new AppControlError("invalid_app_request", 400, "Unsupported connector credential field");
      }
      if (value !== null && (typeof value !== "string" || !value || utf8ByteLength(value) > appCredentialValueLimit(providerId, name))) {
        throw new AppControlError("invalid_app_request", 400, `${name} is invalid`);
      }
    }
    const installation = input.oauthInstallation;
    if (installation && (input.asHub || !["slack", "linear", "vercel", "sentry", "discord"].includes(providerId) ||
        !/^[A-Za-z0-9._-]{1,256}$/u.test(installation.appClientId) ||
        !/^[A-Za-z0-9_-]{1,128}$/u.test(installation.installationId) ||
        (providerId === "vercel" ? !/^icfg_[A-Za-z0-9]{1,80}$/u.test(installation.installationId) ||
          !/^(team|user)_[A-Za-z0-9_-]{1,80}$/u.test(installation.eventScopeId ?? "")
          : providerId === "sentry" ? !CONNECTOR_UUID_RE.test(installation.installationId) || !CONNECTOR_UUID_RE.test(installation.eventScopeId ?? "")
            : providerId === "discord" ? !/^[1-9][0-9]{14,24}$/u.test(installation.appClientId) ||
              !/^[1-9][0-9]{14,24}$/u.test(installation.installationId) ||
              !/^[1-9][0-9]{14,24}$/u.test(installation.eventScopeId ?? "") ||
              !Number.isFinite(Date.parse(installation.discordAuthorizedAt ?? ""))
              : installation.eventScopeId !== undefined))) {
      throw new AppControlError("invalid_app_request", 400, "Invalid OAuth installation");
    }
    const expected = input.expectedInstallationSnapshot;
    if (providerId === "discord" && !input.asHub && input.fields.oauthGuildId && !expected) {
      throw new AppControlError("invalid_app_request", 400, "Discord installation needs its original snapshot");
    }
    const validSnap = (s: { connectionVersion: number; credentialVersion: number; connectionGeneration: string }) =>
      Number.isSafeInteger(s.connectionVersion) && s.connectionVersion >= 1 &&
      Number.isSafeInteger(s.credentialVersion) && s.credentialVersion >= 0 &&
      typeof s.connectionGeneration === "string" && s.connectionGeneration.length > 0 && s.connectionGeneration.length <= 1024;
    if (expected && (input.asHub || providerId !== "discord" || !validSnap(expected) ||
        !["oauthClientId", "oauthGuildId", "oauthUserId"].every((key) => /^[1-9][0-9]{14,24}$/u.test(input.fields[key] ?? "")) ||
        !input.fields.oauthToken || !input.fields.oauthRefreshToken || input.fields.botToken !== null)) {
      throw new AppControlError("invalid_app_request", 400, "Invalid Discord installation snapshot");
    }
    if (providerId === "discord" && installation && (!expected || installation.appClientId !== input.fields.oauthClientId ||
        installation.installationId !== input.fields.oauthGuildId || installation.eventScopeId !== input.fields.oauthUserId)) {
      throw new AppControlError("invalid_app_request", 400, "Discord binding does not match the verified grant");
    }
    const verified = input.verifiedInstallation;
    if ((providerId === "sentry" && installation && !verified) || (verified && (input.asHub || !installation ||
        providerId !== "sentry" || !CONNECTOR_UUID_RE.test(verified.attemptId ?? "") || !validSnap(verified) ||
        input.fields.oauthClientId !== installation.appClientId || input.fields.oauthInstallationId !== installation.installationId ||
        input.fields.oauthAppUuid !== installation.eventScopeId || !input.fields.oauthToken || !input.fields.oauthRefreshToken ||
        input.fields.oauthToken === input.fields.oauthRefreshToken ||
        !/^[1-9][0-9]{0,31}$/u.test(input.fields.oauthOrganizationId ?? "") ||
        !/^[a-z0-9][a-z0-9_-]{0,99}$/u.test(input.fields.oauthOrganization ?? "") ||
        !/^[a-z0-9][a-z0-9_-]{0,99}$/u.test(input.fields.oauthAppSlug ?? "") ||
        normalizeSentryPublicIntegrationScopes(input.fields.oauthScopes) !== input.fields.oauthScopes ||
        !/^[1-9][0-9]{0,15}$/u.test(input.fields.oauthExpiresAt ?? "") || !Number.isSafeInteger(Number(input.fields.oauthExpiresAt))))) {
      throw new AppControlError("invalid_app_request", 400, "Invalid verified installation");
    }
    return this.database.transaction({ requestId: text(input.requestId, "requestId", 200), operation: "app.credentials.put" }, async (tx) => {
      if (!input.asHub) await requireSpaceAdmin(tx, spaceId, actorUserId);
      if (providerId === "discord" && installation) await lockDiscordInstallation(tx, installation);
      if (providerId === "slack" && installation) await claimSlackWorkspace(tx, installation, spaceId, input.at);
      if (verified) await lockSentryAttempt(tx, installation!, spaceId, verified.attemptId, String(input.fields.oauthExpiresAt));
      const connectionId = `${spaceId}:${providerId}`;
      const conn = requireRow(await tx.query<QueryResultRow>({
        name: "app_credential_connection_v2",
        text: "SELECT connection_id,version,search_rank_sequence FROM data.app_connector_connections WHERE connection_id=$1 FOR UPDATE",
        values: [connectionId],
        maxRows: 1,
      }), () => new AppControlError("app_connection_not_found", 404, "App connection not found"));
      const [current] = await tx.query<QueryResultRow>({
        name: "app_credential_lock_v1",
        text: "SELECT * FROM data.app_connector_credentials WHERE connection_id=$1 FOR UPDATE",
        values: [connectionId],
        maxRows: 1,
      });
      const actualSnap = {
        connectionVersion: Number(conn.version),
        credentialVersion: Number(current?.version ?? 0),
        generation: String(conn.search_rank_sequence),
      };
      const checkSnap = (
        snap: { connectionVersion: number; credentialVersion: number; generation: string },
        message: string,
      ) => assertConnectorSnapshotMatch(actualSnap, snap, () => new AppControlError("credential_changed", 409, message, true));
      if (expected) checkSnap({ ...expected, generation: expected.connectionGeneration }, "Discord connection changed during installation");
      if (verified) checkSnap({ ...verified, generation: verified.connectionGeneration }, "Sentry connection changed during installation");
      if (input.expectedGrant) {
        checkSnap({
          connectionVersion: input.expectedGrant.connectionVersion,
          credentialVersion: input.expectedGrant.version,
          generation: input.expectedGrant.connectionGeneration,
        }, "Connector grant changed during the provider request");
      }
      if ((input.asHub || input.expectedVersion !== undefined) && (!Number.isSafeInteger(input.expectedVersion) ||
          input.expectedVersion !== actualSnap.credentialVersion)) {
        throw new AppControlError("credential_changed", 409, "Connector credentials changed during refresh", true);
      }
      const bound = !installation && !input.asHub && current ? (await tx.query<QueryResultRow>({
        name: "app_oauth_installation_held_v1",
        text: "SELECT 1 FROM data.app_connector_oauth_installations WHERE connection_id=$1 AND credential_version=$2 FOR UPDATE",
        values: [connectionId, Number(current.version)],
        maxRows: 1,
      }))[0] : undefined;
      const generatedOnly = !!bound && entries.every(([name, value]) => value !== null && !!input.policy.generated?.includes(name));
      if (providerId === "stripe" && !input.asHub && entries.some(([name]) => name !== "ingressKey")) {
        await tx.query({ name: "stripe_manual_clear_accounts_v1", text: "DELETE FROM data.app_stripe_account_grants WHERE connection_id=$1", values: [connectionId], maxRows: 0 });
      }
      const values = current && !verified && !expected ? await decryptValues(this.material, current) : {};
      const previousGmailValues = providerId === "gmail" ? { ...values } : undefined;
      if (bound && !generatedOnly) {
        for (const name of Object.keys(values)) if (!input.policy.generated?.includes(name)) delete values[name];
      }
      for (const [name, value] of Object.entries(input.initialize ?? {})) if (!values[name]) values[name] = value;
      if (providerId === "discord" && !input.asHub && !expected && Object.hasOwn(input.fields, "botToken")) {
        for (const field of ["oauthToken", "oauthRefreshToken", "oauthExpiresAt", "oauthClientId", "oauthGuildId", "oauthUserId", "oauthScopes"]) delete values[field];
      }
      for (const [name, value] of entries) {
        if (value === null) delete values[name];
        else values[name] = value;
      }
      if (providerId === "gmail") {
        await reconcileGmailRoutingCredentials(tx, this.material, {
          connectionId, previousVersion: actualSnap.credentialVersion,
          generation: actualSnap.generation, before: previousGmailValues!, after: values,
        });
      }
      const names = Object.keys(values).sort();
      if (names.length > MAX_FIELDS) throw new AppControlError("invalid_app_request", 400, "Too many credential fields");
      if ((!input.asHub && !generatedOnly) || names.length === 0) {
        if (providerId === "wecom") {
          await tx.query({ name: "wecom_manual_installation_replace_v1", text: "DELETE FROM data.app_wecom_installations WHERE connection_id=$1", values: [connectionId], maxRows: 0 });
          await tx.query({ name: "wecom_manual_attempt_replace_v1", text: "DELETE FROM data.app_wecom_install_attempts WHERE connection_id=$1", values: [connectionId], maxRows: 0 });
        }
        if (providerId === "googlechat" || providerId === "feishu" || providerId === "telegram" || providerId === "teams") {
          await tx.query({ name: `app_${providerId}_manual_replace_v1`, text: `DELETE FROM data.app_${providerId}_room_bindings WHERE connection_id=$1`, values: [connectionId], maxRows: 0 });
          await tx.query({ name: `app_${providerId}_attempt_clear_v1`, text: `DELETE FROM data.app_${providerId}_link_attempts WHERE connection_id=$1`, values: [connectionId], maxRows: 0 });
        }
        await tx.query({ name: "app_oauth_installation_clear_v1", text: "DELETE FROM data.app_connector_oauth_installations WHERE connection_id=$1", values: [connectionId], maxRows: 0 });
      }
      if (names.length === 0) {
        await tx.query({ name: "app_credential_clear_v1", text: "DELETE FROM data.app_connector_credentials WHERE connection_id=$1", values: [connectionId], maxRows: 0 });
        await advanceCredentialConnection(tx, connectionId, input.at, false);
        return { connectionId, credentialFields: [] as string[] };
      }
      const version = actualSnap.credentialVersion + 1;
      const envelope = await encryptJsonSecret(this.material, envelopeOwner(connectionId), ENVELOPE_REF, version, values);
      const atIso = new Date(input.at).toISOString();
      await tx.query({
        name: "app_credential_upsert_v1",
        text: `INSERT INTO data.app_connector_credentials
          (connection_id,space_id,field_names_json,encrypted_value_json,version,updated_by,created_at,updated_at)
          VALUES ($1,$2,$3::jsonb,$4::jsonb,$5,$6,$7,$7)
          ON CONFLICT (connection_id) DO UPDATE SET field_names_json=EXCLUDED.field_names_json,
            encrypted_value_json=EXCLUDED.encrypted_value_json,version=EXCLUDED.version,
            updated_by=EXCLUDED.updated_by,updated_at=EXCLUDED.updated_at`,
        values: [connectionId, spaceId, JSON.stringify(names), JSON.stringify(envelope), version, actorUserId, atIso],
        maxRows: 0,
      });
      if (installation) {
        await tx.query({
          name: "app_oauth_installation_bind_v3",
          text: `INSERT INTO data.app_connector_oauth_installations
            (connection_id,space_id,provider_id,app_client_id,installation_id,credential_version,updated_at,event_scope_id,grant_generation,discord_authorized_at)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,gen_random_uuid(),$9)`,
          values: [connectionId, spaceId, providerId, installation.appClientId, installation.installationId, version, atIso,
            installation.eventScopeId ?? null, installation.discordAuthorizedAt ?? null],
          maxRows: 0,
        });
      } else if (input.asHub || generatedOnly) {
        await tx.query({
          name: "app_oauth_installation_refresh_v1",
          text: "UPDATE data.app_connector_oauth_installations SET credential_version=$2,updated_at=$3 WHERE connection_id=$1",
          values: [connectionId, version, atIso],
          maxRows: 0,
        });
      }
      if (verified) await consumeSentryAttempt(tx, installation!);
      if (!input.asHub) await advanceCredentialConnection(tx, connectionId, input.at, !!verified);
      return { connectionId, credentialFields: names };
    });
  }

  async installationSnapshot(input: { requestId: string; spaceId: string; actorUserId: string; providerId?: "discord" | "x" | "stripe" }) {
    const spaceId = text(input.spaceId, "spaceId");
    return runControlCommand(
      this.database,
      { context: { requestId: text(input.requestId, "requestId", 200), operation: "app.credentials.installation-snapshot" } },
      async (tx) => {
        await requireSpaceAdmin(tx, spaceId, text(input.actorUserId, "actorUserId"));
        return readInstallationSnapshot(tx, spaceId, input.providerId ?? "sentry");
      },
    );
  }

  async beginSentryInstallation(input: { requestId: string; spaceId: string; actorUserId: string; installation: AppOAuthInstallation }) {
    const spaceId = text(input.spaceId, "spaceId");
    return this.database.transaction({ requestId: text(input.requestId, "requestId", 200), operation: "app.sentry-installation-begin" }, async (tx) => {
      await requireSpaceAdmin(tx, spaceId, text(input.actorUserId, "actorUserId"));
      const attemptId = await beginSentryAttempt(tx, input.installation, spaceId);
      return { ...(await readInstallationSnapshot(tx, spaceId)), attemptId };
    });
  }

  async retireSentryInstallation(input: { requestId: string; appClientId: string; appUuid: string;
    installationId: string; at: string; limit: number }): Promise<number> {
    if (!CONNECTOR_UUID_RE.test(input.appUuid) || !CONNECTOR_UUID_RE.test(input.installationId) ||
        !Number.isSafeInteger(input.limit) || input.limit < 1 || input.limit > 50) {
      throw new AppControlError("invalid_app_request", 400, "Invalid Sentry retirement");
    }
    const clientId = text(input.appClientId, "appClientId", 256);
    return this.database.transaction({ requestId: text(input.requestId, "requestId", 200), operation: "app.sentry-installation-retire" }, async (tx) => {
      await retireSentryAttempt(tx, { appClientId: clientId, eventScopeId: input.appUuid, installationId: input.installationId });
      const read = (after: string | null) => tx.query<QueryResultRow>({
        name: "app_sentry_retirement_lock_v2",
        text: `SELECT c.connection_id FROM data.app_connector_connections c
          JOIN data.app_connector_oauth_installations i ON i.connection_id=c.connection_id AND i.space_id=c.space_id
          JOIN data.app_connector_credentials k ON k.connection_id=c.connection_id AND k.space_id=c.space_id AND k.version=i.credential_version
          WHERE i.provider_id='sentry' AND i.app_client_id=$1 AND i.event_scope_id=$2 AND i.installation_id=$3
            AND ($4::text IS NULL OR c.connection_id>$4) ORDER BY c.connection_id LIMIT $5 FOR UPDATE OF c,k,i`,
        values: [clientId, input.appUuid, input.installationId, after, input.limit],
        maxRows: input.limit,
      });
      let retired = 0;
      for await (const targets of resourcePages(read, (row) => String(row.connection_id), input.limit)) {
        const ids = targets.map((row) => String(row.connection_id));
        await tx.query({ name: "app_sentry_retire_credentials_v1", text: "DELETE FROM data.app_connector_credentials WHERE connection_id=ANY($1::text[])", values: [ids], maxRows: 0 });
        await tx.query({ name: "app_sentry_retire_binding_v1", text: "DELETE FROM data.app_connector_oauth_installations WHERE connection_id=ANY($1::text[])", values: [ids], maxRows: 0 });
        await tx.query({
          name: "app_sentry_retire_connection_v1",
          text: "UPDATE data.app_connector_connections SET status='disconnected',error=NULL,version=version+1,updated_at=$2 WHERE connection_id=ANY($1::text[])",
          values: [ids, new Date(input.at).toISOString()],
          maxRows: 0,
        });
        retired += ids.length;
      }
      return retired;
    });
  }

  async readGenerated(input: { requestId: string; spaceId: string; providerId: string; actorUserId: string;
    generated: readonly string[] }): Promise<Record<string, string>> {
    const spaceId = text(input.spaceId, "spaceId");
    const providerId = text(input.providerId, "providerId", 80).toLowerCase();
    const actorUserId = text(input.actorUserId, "actorUserId");
    const [row] = await this.database.transaction({
      requestId: text(input.requestId, "requestId", 200), operation: "app.credentials.read-generated", statement: "single_read",
    }, (tx) => tx.query<QueryResultRow>({
      name: "app_credential_read_generated_v2",
      text: `WITH ${ADMIN_ACCESS_CTE}
        SELECT (a.authorized IS NOT NULL) AS is_admin, k.*
        FROM (SELECT 1) one LEFT JOIN admin_access a ON TRUE
        LEFT JOIN data.app_connector_credentials k ON a.authorized IS NOT NULL AND k.connection_id=$3 LIMIT 1`,
      values: [spaceId, actorUserId, `${spaceId}:${providerId}`],
      maxRows: 1,
    }));
    if (row?.is_admin !== true) throw new AppControlError("space_not_found", 404, "Space not found");
    if (!row.connection_id) return {};
    const values = await decryptValues(this.material, row);
    return Object.fromEntries(Object.entries(values).filter(([name]) => input.generated.includes(name)));
  }

  resolve(input: { requestId: string; spaceId: string; providerId: string }): Promise<ResolvedAppCredentials | null> {
    return this.readCredentials(input, null);
  }

  resolveForAdmin(input: { requestId: string; spaceId: string; providerId: string; actorUserId: string }): Promise<ResolvedAppCredentials | null> {
    return this.readCredentials(input, text(input.actorUserId, "actorUserId"));
  }

  private async readCredentials(input: { requestId: string; spaceId: string; providerId: string }, actorUserId: string | null):
    Promise<ResolvedAppCredentials | null> {
    const spaceId = text(input.spaceId, "spaceId");
    const providerId = text(input.providerId, "providerId", 80).toLowerCase();
    const requestId = text(input.requestId, "requestId", 200);
    const connectionId = `${spaceId}:${providerId}`;
    const [found] = await this.database.transaction({ requestId, operation: "app.credentials.resolve", statement: "single_read" }, (tx) =>
      actorUserId !== null
        ? tx.query<QueryResultRow>({
          name: "app_credential_resolve_admin_v1",
          text: `WITH ${ADMIN_ACCESS_CTE}, credential_row AS (
              ${CREDENTIAL_RESOLVE_SELECT}
              WHERE EXISTS (SELECT 1 FROM admin_access) AND k.connection_id=$3
                AND NOT EXISTS (SELECT 1 FROM data.space_deletions d WHERE d.space_id=k.space_id) LIMIT 1
            )
            SELECT (a.authorized IS NOT NULL) AS is_admin, r.*
            FROM (SELECT 1) one LEFT JOIN admin_access a ON TRUE LEFT JOIN credential_row r ON TRUE LIMIT 1`,
          values: [spaceId, actorUserId, connectionId],
          maxRows: 1,
        })
        : tx.query<QueryResultRow>({
          name: "app_credential_resolve_v3",
          text: `${CREDENTIAL_RESOLVE_SELECT}
            WHERE k.connection_id=$1 AND NOT EXISTS (SELECT 1 FROM data.space_deletions d WHERE d.space_id=k.space_id) LIMIT 1`,
          values: [connectionId],
          maxRows: 1,
        }));
    if (actorUserId !== null && found?.is_admin !== true) throw new AppControlError("space_not_found", 404, "Space not found");
    const row = actorUserId !== null ? (found?.connection_id ? found : undefined) : found;
    if (!row) return null;
    return compact({
      connectionId: String(row.connection_id), spaceId: String(row.space_id), providerId: String(row.provider_id),
      status: String(row.status), createdBy: String(row.created_by), version: Number(row.version),
      connectionVersion: Number(row.connection_version), connectionGeneration: String(row.search_rank_sequence),
      values: await decryptValues(this.material, row),
      oauthGrant: row.bound_connection_id ? {
        grantGeneration: row.grant_generation === null ? null : String(row.grant_generation),
        workspaceShared: row.workspace_shared === true,
      } : undefined,
    });
  }
}
