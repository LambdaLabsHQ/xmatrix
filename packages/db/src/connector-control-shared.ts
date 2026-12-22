import { sha256Hex } from "@xmatrix/protocol";
import type { QueryResultRow } from "pg";
import type { DatabaseRequestContext } from "./context.js";
import type { AuthorityDatabase, DatabaseQuery, DatabaseTransaction } from "./contracts.js";
import { linkDatabaseFailures } from "./database-failure-evidence.js";
import { DatabaseCommitUnknownError } from "./errors.js";
import { decryptSecretValue, encryptSecretValue, type CiphertextEnvelope } from "./secret-value-control.js";
import { retryTransactionBeforeCommit, writeWithCommitCheck } from "./transaction-recovery.js";

export const CONNECTOR_UUID_RE = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
export const CONNECTOR_SHA256_RE = /^[a-f0-9]{64}$/u;

export function assertUncachedAuthority(database: AuthorityDatabase, onInvalid: () => Error): void {
  if (database.cacheMode !== "disabled") throw onInvalid();
}

export function assertPrimarySecretAuthority(database: AuthorityDatabase, material: string, onInvalid: () => Error): void {
  if (database.cacheMode !== "disabled" || !material) throw onInvalid();
}

export async function advisoryXactLock(tx: DatabaseTransaction, name: string, lockKey?: string, literalSql?: string): Promise<void> {
  await tx.query({
    name,
    text: literalSql ?? "SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
    values: literalSql ? [] : [lockKey!],
    maxRows: 1,
  });
}

export async function requireActiveSpaceAdmin(
  tx: DatabaseTransaction,
  name: string,
  spaceId: string,
  userId: string,
  onDenied: () => Error,
  options: { checkAccountFence?: boolean } = {},
): Promise<void> {
  const accountFence = options.checkAccountFence
    ? " AND NOT EXISTS (SELECT 1 FROM data.account_deletion_fences WHERE user_id=$2 AND (committed OR expires_at>clock_timestamp()))"
    : "";
  const rows = await tx.query<QueryResultRow>({
    name,
    text: `SELECT role FROM data.space_members
      WHERE space_id=$1 AND user_id=$2 AND NOT EXISTS (SELECT 1 FROM data.space_deletions WHERE space_id=$1)${accountFence}
      LIMIT 1 FOR SHARE`,
    values: [spaceId, userId],
    maxRows: 1,
  });
  if (rows[0]?.role !== "owner" && rows[0]?.role !== "admin") throw onDenied();
}

export async function lockConnectorSnapshot(
  tx: DatabaseTransaction,
  connectionQueryName: string,
  credentialQueryName: string,
  connectionId: string,
  providerId: string | null,
  onMissing: () => Error,
): Promise<{ spaceId: string; connectionVersion: number; credentialVersion: number; generation: string }> {
  const providerFilter = providerId === null ? "" : " AND provider_id=$2";
  const connections = await tx.query<QueryResultRow>({
    name: connectionQueryName,
    text: `SELECT space_id,version,search_rank_sequence FROM data.app_connector_connections
      WHERE connection_id=$1${providerFilter} FOR UPDATE`,
    values: providerId === null ? [connectionId] : [connectionId, providerId],
    maxRows: 1,
  });
  const conn = connections[0];
  if (!conn) throw onMissing();
  const credentials = await tx.query<QueryResultRow>({
    name: credentialQueryName,
    text: "SELECT version FROM data.app_connector_credentials WHERE connection_id=$1 FOR UPDATE",
    values: [connectionId],
    maxRows: 1,
  });
  return {
    spaceId: String(conn.space_id),
    connectionVersion: Number(conn.version),
    credentialVersion: Number(credentials[0]?.version ?? 0),
    generation: String(conn.search_rank_sequence),
  };
}

export function assertConnectorSnapshotMatch(
  actual: { connectionVersion: number; credentialVersion: number; generation: string; spaceId?: string },
  expected: { connectionVersion: number; credentialVersion: number; generation: string; spaceId?: string },
  onMismatch: () => Error,
): void {
  if (
    actual.connectionVersion !== expected.connectionVersion ||
    actual.credentialVersion !== expected.credentialVersion ||
    actual.generation !== expected.generation ||
    (expected.spaceId !== undefined && actual.spaceId !== expected.spaceId)
  ) throw onMismatch();
}

export async function hashHexState(value: string, onInvalid: () => Error): Promise<string> {
  if (!CONNECTOR_SHA256_RE.test(value)) throw onInvalid();
  return sha256Hex(value);
}

export function encryptJsonSecret(
  material: string, ownerUserId: string, secretRef: string, version: number, value: unknown,
): Promise<CiphertextEnvelope> {
  return encryptSecretValue(material, ownerUserId, secretRef, version, JSON.stringify(value));
}

export async function decryptJsonSecret(
  material: string, ownerUserId: string, secretRef: string, version: number, envelope: unknown,
): Promise<unknown> {
  return JSON.parse(await decryptSecretValue(material, {
    owner_user_id: ownerUserId, secret_ref: secretRef, authority_version: version, encrypted_value_json: envelope,
  })) as unknown;
}

/** Runs a post-COMMIT reconciled write where a confirmed no-op suppresses `DatabaseCommitUnknownError`. */
export async function runReconciledNoopWrite<T>(
  database: AuthorityDatabase,
  context: Pick<DatabaseRequestContext, "requestId" | "operation" | "placement">,
  write: (tx: DatabaseTransaction, confirmWith: (query: DatabaseQuery) => void, markNoop: () => void) => Promise<T>,
): Promise<T> {
  let noopValue: { value: T } | undefined;
  try {
    return await writeWithCommitCheck(database, context, async (tx, confirmWith) => {
      noopValue = undefined;
      let hasConfirm = false, isNoop = false;
      const value = await write(tx, (query) => { hasConfirm = true; confirmWith(query); }, () => { isNoop = true; });
      if (isNoop && !hasConfirm) noopValue = { value };
      return value;
    });
  } catch (error) {
    if (error instanceof DatabaseCommitUnknownError && noopValue) return noopValue.value;
    throw error;
  }
}

/** Runs a pre-COMMIT retryable write and reconciles `DatabaseCommitUnknownError` via a single-read probe. */
export async function runWriteWithUnknownReconcile<T>(
  database: AuthorityDatabase,
  context: DatabaseRequestContext,
  reconcileOperation: string,
  write: (tx: DatabaseTransaction) => Promise<T>,
  reconcile: (tx: DatabaseTransaction) => Promise<T | undefined>,
  options: { onNoopBeforeCommit?: () => T | undefined } = {},
): Promise<T> {
  try {
    return await retryTransactionBeforeCommit(database, context, write);
  } catch (error) {
    if (!(error instanceof DatabaseCommitUnknownError)) throw error;
    const noop = options.onNoopBeforeCommit?.();
    if (noop !== undefined) return noop;
    try {
      const recovered = await retryTransactionBeforeCommit(
        database, { ...context, operation: reconcileOperation, statement: "single_read" }, reconcile,
      );
      if (recovered !== undefined) return recovered;
    } catch (reconcileError) {
      linkDatabaseFailures(reconcileError, error);
      throw reconcileError;
    }
    throw error;
  }
}

/** Bounded cleanup of expired company install attempts and aged lifecycle fences. */
export async function maintainCompanyInstallTables(
  tx: DatabaseTransaction,
  config: { attemptQueryName: string; attemptTable: string; fenceQueryName: string; fenceTable: string; grantTable: string },
): Promise<void> {
  await tx.query({
    name: config.attemptQueryName,
    text: `DELETE FROM ${config.attemptTable} WHERE state_digest IN
      (SELECT state_digest FROM ${config.attemptTable} WHERE expires_at<=clock_timestamp()
        ORDER BY expires_at LIMIT 64 FOR UPDATE SKIP LOCKED)`,
    values: [], maxRows: 0,
  });
  await tx.query({
    name: config.fenceQueryName,
    text: `DELETE FROM ${config.fenceTable} WHERE (app_identity,company_digest) IN
      (SELECT f.app_identity,f.company_digest FROM ${config.fenceTable} f
        WHERE changed_at<clock_timestamp()-interval '11 minutes'
          AND NOT EXISTS (SELECT 1 FROM ${config.grantTable} g WHERE g.app_identity=f.app_identity
            AND g.company_digest=f.company_digest AND g.started_at<=f.changed_at)
        ORDER BY changed_at LIMIT 64 FOR UPDATE SKIP LOCKED)`,
    values: [], maxRows: 0,
  });
}

/** Enforces a bounded count check on a company installation or attempt table. */
export async function checkCompanyCapacity(
  tx: DatabaseTransaction,
  config: { name: string; table: string; whereSql: string; values: readonly unknown[]; limit: number; onFull: () => never },
): Promise<void> {
  const rows = await tx.query<QueryResultRow>({
    name: config.name,
    text: `SELECT count(*) AS n FROM (SELECT 1 FROM ${config.table} WHERE ${config.whereSql} LIMIT ${config.limit}) bounded`,
    values: [...config.values], maxRows: 1,
  });
  if (Number(rows[0]?.n) >= config.limit) config.onFull();
}

/** Retires manual credentials, activates the connection, and consumes the install attempt. */
export async function finalizeCompanyInstall(
  tx: DatabaseTransaction,
  config: {
    connectionId: unknown; stateDigest: unknown; attemptTable: string;
    manualClearName: string; activateName: string; consumeName: string;
  },
): Promise<void> {
  await tx.query({ name: config.manualClearName, text: "DELETE FROM data.app_connector_credentials WHERE connection_id=$1",
    values: [config.connectionId], maxRows: 0 });
  await tx.query({
    name: config.activateName,
    text: `UPDATE data.app_connector_connections SET status='configured',error=NULL,
      version=version+1,last_checked_at=statement_timestamp(),updated_at=statement_timestamp() WHERE connection_id=$1`,
    values: [config.connectionId], maxRows: 0,
  });
  await tx.query({ name: config.consumeName, text: `DELETE FROM ${config.attemptTable} WHERE state_digest=$1`,
    values: [config.stateDigest], maxRows: 0 });
}

/** Purges retired company grants, pending attempts, and disconnects affected connections. */
export async function purgeCompanyRetirement(
  tx: DatabaseTransaction,
  config: {
    ids: string[]; states: string[]; grantTable: string; attemptTable: string;
    privatePurgeName: string; attemptPurgeName: string; statusUpdateName: string;
  },
): Promise<void> {
  await tx.query({ name: config.privatePurgeName, text: `DELETE FROM ${config.grantTable} WHERE connection_id=ANY($1::text[])`,
    values: [config.ids], maxRows: 0 });
  await tx.query({ name: config.attemptPurgeName, text: `DELETE FROM ${config.attemptTable} WHERE state_digest=ANY($1::text[])`,
    values: [config.states], maxRows: 0 });
  await tx.query({
    name: config.statusUpdateName,
    text: `UPDATE data.app_connector_connections SET status='disconnected',error=NULL,
      version=version+1,updated_at=statement_timestamp() WHERE connection_id=ANY($1::text[])`,
    values: [config.ids], maxRows: 0,
  });
}
