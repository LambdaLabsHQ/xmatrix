import { linkDatabaseFailures } from "./database-failure-evidence.js";
import { lostBeforeCommit, lockTimeoutBeforeCommit, databaseReplayExhausted } from "./client.js";
import { DatabaseCommitUnknownError } from "./errors.js";
import type { AuthorityDatabase, DatabaseQuery, DatabaseTransaction } from "./contracts.js";
import type { DatabaseRequestContext } from "./context.js";

/**
 * Only for database-only work: its owner closes the failed session before
 * this one replay takes a fresh checkout. COMMIT/PREPARE uncertainty and
 * answered database errors still escape to the caller's reconciliation; the
 * one exception a caller may opt into is a lock-deadline abort (`55P03`),
 * which released its locks and committed nothing. A lost opening or single read is replayed
 * by the database client itself; once that replay is spent, so is this one.
 * An optional Unix millisecond cutoff limits when a replay may start. It
 * never cancels an in-flight write or prevents a COMMIT check.
 */
export async function retryBeforeCommit<T>(run: () => Promise<T>,
  options: { lockTimeout?: boolean; replayBeforeMs?: number } = {}): Promise<T> {
  try { return await run(); }
  catch (error) {
    if (databaseReplayExhausted(error) ||
        (options.replayBeforeMs !== undefined && Date.now() >= options.replayBeforeMs) ||
        (!lostBeforeCommit(error) && !(options.lockTimeout && lockTimeoutBeforeCommit(error)))) throw error;
    try { return await run(); }
    catch (retryError) { linkDatabaseFailures(retryError, error); throw retryError; }
  }
}

/** Database-only commands own a fresh session per attempt, even when given a request session. */
export function retryTransactionBeforeCommit<T>(database: AuthorityDatabase, context: DatabaseRequestContext,
  callback: (transaction: DatabaseTransaction) => Promise<T>, replayBeforeMs?: number): Promise<T> {
  return retryBeforeCommit(async () => {
    if (typeof database.openSession !== "function") return database.transaction(context, callback);
    const session = database.openSession();
    try { return await session.transaction(context, callback); }
    finally { await session.close(); }
  }, { lockTimeout: true, replayBeforeMs });
}

/**
 * A returned write can supply one read that proves this exact transaction
 * committed. Never rerun the write after COMMIT. Missing, superseded or
 * unreadable evidence leaves the original uncertainty with the caller.
 */
export async function writeWithCommitCheck<T>(database: AuthorityDatabase,
  context: Pick<DatabaseRequestContext, "requestId" | "operation" | "placement">,
  write: (tx: DatabaseTransaction, confirmWith: (query: DatabaseQuery) => void) => Promise<T>,
  replayBeforeMs?: number): Promise<T> {
  let pending: { value: T; query: DatabaseQuery } | undefined;
  try {
    return await retryTransactionBeforeCommit(database, context, async tx => {
      pending = undefined;
      let receipt: DatabaseQuery | undefined;
      const value = await write(tx, query => { receipt = query; });
      if (receipt) pending = { value, query: receipt };
      return value;
    }, replayBeforeMs);
  } catch (error) {
    if (!(error instanceof DatabaseCommitUnknownError) || !pending) throw error;
    const { value, query } = pending;
    try {
      const [row] = await retryTransactionBeforeCommit(database, {
        ...context, operation: `${context.operation}.reconcile`, statement: "single_read",
      }, tx => tx.query<{ confirmed: boolean }>(query));
      if (row?.confirmed === true) return value;
    } catch (readError) {
      linkDatabaseFailures(error, error, readError);
    }
    throw error;
  }
}
