import type { QueryResultRow } from "pg";
import type { DatabaseTransaction } from "./contracts.js";

/** Executes a statement with no returned rows (`maxRows: 0`). */
export async function execQuery(
  tx: DatabaseTransaction,
  name: string,
  text: string,
  values?: readonly unknown[],
): Promise<void> {
  await tx.query({ name, text, ...(values !== undefined ? { values } : {}), maxRows: 0 });
}

/** Runs a single-row query (`maxRows: 1`) and returns the first row or undefined. */
export async function queryOne<Row extends QueryResultRow = QueryResultRow>(
  tx: DatabaseTransaction,
  name: string,
  text: string,
  values?: readonly unknown[],
): Promise<Row | undefined> {
  return (await tx.query<Row>({ name, text, ...(values !== undefined ? { values } : {}), maxRows: 1 }))[0];
}

/** Runs a single-row query (`maxRows: 1`) and throws `onMissing()` if absent. */
export async function queryRequired<Row extends QueryResultRow = QueryResultRow>(
  tx: DatabaseTransaction,
  name: string,
  text: string,
  values: readonly unknown[] | undefined,
  onMissing: () => Error,
): Promise<Row> {
  const row = await queryOne<Row>(tx, name, text, values);
  if (row === undefined) throw onMissing();
  return row;
}

/** Runs a bounded multi-row query. */
export function queryRows<Row extends QueryResultRow = QueryResultRow>(
  tx: DatabaseTransaction,
  name: string,
  text: string,
  values: readonly unknown[] | undefined,
  maxRows: number,
): Promise<readonly Row[]> {
  return tx.query<Row>({ name, text, ...(values !== undefined ? { values } : {}), maxRows });
}

/** The user's role in the Space, or null when they are not a member. */
export async function spaceMemberRole(transaction: DatabaseTransaction, name: string, spaceId: string,
  userId: string): Promise<string | null> {
  const row = await queryOne(transaction, name,
    "SELECT role FROM data.space_members WHERE space_id=$1 AND user_id=$2 LIMIT 1", [spaceId, userId]);
  return row ? String(row.role) : null;
}

/**
 * Appends one `data.space_members` row. Every Space-control path and the
 * deletion restore path write the same nine columns, so they share this one
 * statement and keep only their own telemetry name and values. The written row
 * is identical to the statement each caller used to inline.
 */
export async function insertSpaceMember(
  transaction: DatabaseTransaction,
  input: {
    name: string;
    spaceId: string;
    userId: string;
    role: string;
    version: number;
    email: string | null;
    displayName: string | null;
    avatarUrl: string | null;
    createdAt: string;
    updatedAt: string;
  },
): Promise<void> {
  await execQuery(transaction, input.name, `INSERT INTO data.space_members
      (space_id,user_id,role,version,email,display_name,avatar_url,created_at,updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [input.spaceId, input.userId, input.role, input.version, input.email,
      input.displayName, input.avatarUrl, input.createdAt, input.updatedAt]);
}
