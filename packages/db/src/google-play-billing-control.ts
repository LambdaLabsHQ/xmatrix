import type { AuthorityDatabase } from "./contracts.js";
import { BillingControlError, PostgresBillingRepository } from "./billing-control.js";
import { claimStorePurchase, reserveStorePurchase, resolveStorePurchase } from "./store-purchase-tokens.js";

export type GooglePlayEnvironment = "Production" | "Test";

export interface GooglePlayAccountBinding {
  accountToken: string;
  spaceId: string;
  ownerUserId: string;
  accountDeleted: boolean;
}

const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;

/** Immutable global purchase identity; this table does not grant entitlements. */
export class PostgresGooglePlayBillingRepository {
  constructor(private readonly database: AuthorityDatabase, private readonly billing: PostgresBillingRepository) {
    if (database.cacheMode !== "disabled") throw new BillingControlError("cached_authority_forbidden", 500, "Google Play billing requires uncached authority");
  }

  async prepare(input: { requestId: string; commandId: string; spaceId: string; actorUserId: string; interval: "month" | "year"; productId: string }) {
    const accountToken = await reserveStorePurchase(this.database, this.billing, { provider: "google", table: "control.google_play_account_tokens",
      column: "account_token", statement: "google_play_account_token_create_v1", operation: "google-play.purchase.prepare" }, input);
    return { accountToken };
  }

  async resolve(requestId: string, token: string): Promise<GooglePlayAccountBinding | null> {
    const resolved = await resolveStorePurchase(this.database, { table: "control.google_play_account_tokens",
      column: "account_token", statement: "google_play_account_token_read_v1", operation: "google-play.purchase.resolve" }, requestId, token);
    return resolved ? { accountToken: resolved.token, spaceId: resolved.spaceId, ownerUserId: resolved.ownerUserId, accountDeleted: resolved.accountDeleted } : null;
  }

  /** Bind a purchase token to its account token for good; a second account is refused. */
  async claim(requestId: string, environment: GooglePlayEnvironment, purchaseTokenDigest: string, token: string): Promise<void> {
    if (!["Production", "Test"].includes(environment) || !/^[0-9a-f]{64}$/.test(purchaseTokenDigest) || !UUID.test(token)) {
      throw new BillingControlError("invalid_google_play_purchase", 400, "Invalid Google Play purchase identifier");
    }
    await claimStorePurchase(this.database, {
      table: "control.google_play_purchase_bindings", purchaseColumn: "purchase_token_digest", tokenColumn: "account_token",
      claimStatement: "google_play_purchase_claim_v1", readStatement: "google_play_purchase_binding_v1",
      operation: "google-play.subscription.claim", conflictCode: "google_play_subscription_bound_elsewhere",
      conflictMessage: "This Google Play subscription is already bound to another Space; rebinding is not supported",
    }, requestId, environment, purchaseTokenDigest, token);
  }
}
