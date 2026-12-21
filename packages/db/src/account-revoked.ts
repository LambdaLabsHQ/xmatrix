import { ACCOUNT_REVOKED_STATES } from "@xmatrix/protocol";
import type { DatabaseTransaction } from "./contracts.js";

/**
 * Whether the account a user id expression names was deleted: the directory's
 * request reached commit. Every reader of that fact (sign-in, daemons, Apple
 * notifications, Space restore) tests it through this one predicate.
 */
export function accountRevokedSql(userId: string): string {
  return `EXISTS (SELECT 1 FROM control.account_deletion_requests revoked WHERE revoked.user_id=${userId}
    AND revoked.state IN (${ACCOUNT_REVOKED_STATES.map((state) => `'${state}'`).join(",")}))`;
}

/** Read on the directory, which owns deletion decisions. */
export async function accountIdentityRevoked(tx: DatabaseTransaction, userId: string): Promise<boolean> {
  const rows = await tx.query<{ revoked: boolean }>({ name: "account_identity_revoked_v1",
    text: `SELECT ${accountRevokedSql("$1")} AS revoked`, values: [userId], maxRows: 1 });
  return rows[0]?.revoked === true;
}
