import type { AuthorityDatabase } from "./contracts.js";
import { BillingControlError, type BillingProvider, type PostgresBillingRepository } from "./billing-control.js";
import { accountRevokedSql } from "./account-deletion.js";

const STORE_TOKEN_UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;

/** Where one app store keeps its global purchase-owner tokens. */
export interface StoreTokenTable {
  provider: Exclude<BillingProvider, "stripe">;
  table: "control.apple_account_tokens" | "control.google_play_account_tokens";
  column: "app_account_token" | "account_token";
  statement: string;
  operation: string;
}

export interface StoreBindingTable {
  table: "control.apple_subscription_bindings" | "control.google_play_purchase_bindings";
  purchaseColumn: "original_transaction_id" | "purchase_token_digest";
  tokenColumn: "app_account_token" | "account_token";
  claimStatement: string;
  readStatement: string;
  operation: string;
  conflictCode: string;
  conflictMessage: string;
}

/**
 * Reserve a one-seat store checkout for the Space owner, then return the
 * stable token the store carries with the purchase. The Space transaction
 * verifies the owner, one human seat and any provider conflict first.
 */
export async function reserveStorePurchase(database: AuthorityDatabase, billing: PostgresBillingRepository, store: StoreTokenTable,
  input: { requestId: string; commandId: string; spaceId: string; actorUserId: string; interval: "month" | "year"; productId: string }): Promise<string> {
  await billing.createCheckoutIntent({ ...input, priceId: input.productId, seatQuantity: 1, billingProvider: store.provider });
  return database.transaction({ requestId: input.requestId, operation: store.operation }, async (tx) => {
    const rows = await tx.query<Record<string, string>>({
      name: store.statement,
      text: `INSERT INTO ${store.table}(${store.column},space_id,owner_user_id)
        VALUES ($1,$2,$3) ON CONFLICT (space_id,owner_user_id)
        DO UPDATE SET space_id=EXCLUDED.space_id RETURNING ${store.column}`,
      values: [crypto.randomUUID(), input.spaceId, input.actorUserId], maxRows: 1,
    });
    return rows[0][store.column];
  });
}

export async function resolveStorePurchase(
  database: AuthorityDatabase,
  store: Pick<StoreTokenTable, "table" | "column" | "statement" | "operation">,
  requestId: string,
  token: string,
): Promise<{ token: string; spaceId: string; ownerUserId: string; accountDeleted: boolean } | null> {
  if (!STORE_TOKEN_UUID.test(token)) return null;
  return database.transaction({ requestId, operation: store.operation }, async (tx) => {
    const rows = await tx.query<Record<string, unknown>>({
      name: store.statement,
      text: `SELECT t.${store.column} AS token,t.space_id,t.owner_user_id,
        ${accountRevokedSql("t.owner_user_id")} AS account_deleted
        FROM ${store.table} t WHERE t.${store.column}=$1 LIMIT 1`,
      values: [token], maxRows: 1,
    });
    const row = rows[0];
    return row ? { token: String(row.token), spaceId: String(row.space_id), ownerUserId: String(row.owner_user_id), accountDeleted: Boolean(row.account_deleted) } : null;
  });
}

export async function claimStorePurchase(
  database: AuthorityDatabase,
  binding: StoreBindingTable,
  requestId: string,
  environment: string,
  purchaseKey: string,
  token: string,
): Promise<void> {
  await database.transaction({ requestId, operation: binding.operation }, async (tx) => {
    await tx.query({
      name: binding.claimStatement,
      text: `INSERT INTO ${binding.table}
        (environment,${binding.purchaseColumn},${binding.tokenColumn}) VALUES ($1,$2,$3)
        ON CONFLICT (environment,${binding.purchaseColumn}) DO NOTHING`,
      values: [environment, purchaseKey, token], maxRows: 0,
    });
    const rows = await tx.query<Record<string, string>>({
      name: binding.readStatement,
      text: `SELECT ${binding.tokenColumn} FROM ${binding.table}
        WHERE environment=$1 AND ${binding.purchaseColumn}=$2 FOR UPDATE`,
      values: [environment, purchaseKey], maxRows: 1,
    });
    if (rows[0]?.[binding.tokenColumn]?.toLowerCase() !== token.toLowerCase()) {
      throw new BillingControlError(binding.conflictCode, 409, binding.conflictMessage);
    }
  });
}
