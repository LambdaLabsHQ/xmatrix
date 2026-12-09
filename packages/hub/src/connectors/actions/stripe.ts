import { createDeclarativeGatewayActions } from "../gateway";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionContext } from "../provider";
import { STRIPE_ACCOUNT_ID } from "../stripe-oauth";

/*
 * Read-only Stripe REPL gateway over the Space's retained Stripe App OAuth
 * grants (docs/connectors/stripe.md). Restricted to the five granted read
 * permissions: event_read, payment_intent_read, invoice_read,
 * subscription_read, dispute_read.
 */

function capability(context: ConnectorActionContext) {
  if (!context.stripe) throw new ProviderRequestError(403, "Connect a Stripe account with OAuth before running this action");
  return context.stripe;
}

function requireAccount({ account }: { account?: string }): void {
  if (!account || !STRIPE_ACCOUNT_ID.test(account)) {
    throw new ProviderRequestError(400, "Name an explicit Stripe account ID (acct_…) before the path, e.g. @stripe:api_read:acct_123:/v1/invoices?limit=10");
  }
}

const STRIPE_GATEWAY = createDeclarativeGatewayActions({
  providerId: "stripe",
  providerName: "Stripe",
  requires: [],
  allowAccountPrefix: true,
  recipes: [
    "Every `api_read` prefixes the connected Stripe account ID: `@stripe:api_read:<acct_…>:/v1/invoices?status=open&limit=10 select=data[].{id,amount_due,status}`.",
    "Paginate with `limit=1..100` and `starting_after=<last_id>`; filter timestamps with `created[gte]=<unix_seconds>` / `created[lte]=<unix_seconds>`.",
    "Only the five read-only OAuth scope resources (`events`, `payment_intents`, `invoices`, `subscriptions`, `disputes`) are exposed.",
  ],
  async send({ context, account, path, query }) {
    requireAccount({ account });
    const qs = new URLSearchParams(query as [string, string][]).toString();
    return capability(context).request(account!, qs ? `${path}?${qs}` : path);
  },
  routes: [
    { method: "GET", pattern: "/v1/events", effect: "read", guard: requireAccount, summary: "List Stripe events (type, limit, starting_after, created[gte/lte])" },
    { method: "GET", pattern: "/v1/events/{id}", effect: "read", params: { id: /^evt_[A-Za-z0-9_]{1,128}$/u }, guard: requireAccount, summary: "Read one Stripe event (evt_…)" },
    { method: "GET", pattern: "/v1/payment_intents", effect: "read", guard: requireAccount, summary: "List PaymentIntents (customer, limit, starting_after, created[gte/lte])" },
    { method: "GET", pattern: "/v1/payment_intents/{id}", effect: "read", params: { id: /^pi_[A-Za-z0-9_]{1,128}$/u }, guard: requireAccount, summary: "Read one PaymentIntent including last_payment_error (pi_…)" },
    { method: "GET", pattern: "/v1/invoices", effect: "read", guard: requireAccount, summary: "List invoices (status, customer, subscription, limit, starting_after)" },
    { method: "GET", pattern: "/v1/invoices/{id}", effect: "read", params: { id: /^in_[A-Za-z0-9_]{1,128}$/u }, guard: requireAccount, summary: "Read one invoice (in_…)" },
    { method: "GET", pattern: "/v1/subscriptions", effect: "read", guard: requireAccount, summary: "List subscriptions (status, customer, limit, starting_after)" },
    { method: "GET", pattern: "/v1/subscriptions/{id}", effect: "read", params: { id: /^sub_[A-Za-z0-9_]{1,128}$/u }, guard: requireAccount, summary: "Read one subscription (sub_…)" },
    { method: "GET", pattern: "/v1/disputes", effect: "read", guard: requireAccount, summary: "List disputes (payment_intent, limit, starting_after)" },
    { method: "GET", pattern: "/v1/disputes/{id}", effect: "read", params: { id: /^(?:dp|du)_[A-Za-z0-9_]{1,128}$/u }, guard: requireAccount, summary: "Read one dispute (dp_… / du_…)" },
  ],
});

export const STRIPE_ACTIONS: Record<string, ConnectorAction> = {
  accounts: {
    effect: "read", requires: [],
    parse: statement => statement.target === "*" && !statement.text.trim() ? {} : "list connected Stripe accounts with @stripe:accounts:*",
    async execute(context) {
      const ids = await capability(context).accounts();
      return {
        summary: ids.length
          ? `Connected Stripe accounts (${ids.length}):\n${ids.join("\n")}`
          : "No active OAuth-connected Stripe accounts in this Space.",
      };
    },
  },
  ...STRIPE_GATEWAY,
};
