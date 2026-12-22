import type { Env } from "../types";
import { trimmedConnectorEnv } from "./connector-env";
import { ProviderRequestError, providerJson } from "./http";

export const STRIPE_ACCOUNT_ID = /^acct_[A-Za-z0-9]{1,64}$/u;
const STRIPE_CLIENT_ID = /^ca_[A-Za-z0-9]+$/u;
const STRIPE_SECRET_KEY = /^sk_(?:live|test)_[A-Za-z0-9]+$/u;
const STRIPE_SIGNING_SECRET = /^whsec_[A-Za-z0-9]+$/u;
const EXTERNAL_AUTHORIZE_PATH = /^\/oauth\/v2\/chnlink_[A-Za-z0-9]+\/authorize$/u;
const STANDARD_AUTHORIZE_URL = "https://marketplace.stripe.com/oauth/v2/authorize";

export const stripeAppSecretsReady = (env: Env): boolean =>
  STRIPE_CLIENT_ID.test(trimmedConnectorEnv(env, "CONNECTOR_STRIPE_CLIENT_ID"))
  && STRIPE_SECRET_KEY.test(trimmedConnectorEnv(env, "CONNECTOR_STRIPE_CLIENT_SECRET"))
  && STRIPE_SIGNING_SECRET.test(trimmedConnectorEnv(env, "CONNECTOR_STRIPE_SIGNING_SECRET"));

export function stripeConnectOffered(env: Env, spaceId: string | undefined): boolean {
  if (!stripeAppSecretsReady(env)) return false;
  if (trimmedConnectorEnv(env, "CONNECTOR_STRIPE_OAUTH_PUBLIC") === "marketplace") return true;
  const path = trimmedConnectorEnv(env, "CONNECTOR_STRIPE_EXTERNAL_AUTHORIZE_PATH");
  const acceptance = trimmedConnectorEnv(env, "CONNECTOR_STRIPE_ACCEPTANCE_SPACE_ID");
  return EXTERNAL_AUTHORIZE_PATH.test(path) && acceptance.length > 0 && acceptance.length <= 180 && spaceId === acceptance;
}

export function stripeAuthorizeEndpoint(env: Env, spaceId: string): string | undefined {
  if (!stripeConnectOffered(env, spaceId)) return undefined;
  return trimmedConnectorEnv(env, "CONNECTOR_STRIPE_OAUTH_PUBLIC") === "marketplace"
    ? STANDARD_AUTHORIZE_URL
    : `https://marketplace.stripe.com${trimmedConnectorEnv(env, "CONNECTOR_STRIPE_EXTERNAL_AUTHORIZE_PATH")}`;
}

export function allowedStripeAuthorizeUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.origin === "https://marketplace.stripe.com" && url.search === "" && url.hash === ""
      && (url.pathname === "/oauth/v2/authorize" || EXTERNAL_AUTHORIZE_PATH.test(url.pathname));
  } catch { return false; }
}

export function validateStripeGrant(payload: Record<string, unknown>, expectedAccount?: string): string {
  const account = payload.stripe_user_id, refresh = payload.refresh_token;
  const seconds = payload.expires_in === undefined ? 3_600 : Number(payload.expires_in);
  if (
    typeof payload.access_token !== "string" || !payload.access_token || payload.access_token.length > 4_096
    || typeof payload.token_type !== "string" || payload.token_type.toLowerCase() !== "bearer"
    || typeof refresh !== "string" || !refresh || refresh.length > 4_096 || refresh === payload.access_token
    || typeof account !== "string" || !STRIPE_ACCOUNT_ID.test(account)
    || (expectedAccount !== undefined && account !== expectedAccount)
    || payload.scope !== "stripe_apps" || typeof payload.livemode !== "boolean"
    || !Number.isSafeInteger(seconds) || seconds <= 0 || seconds > 7_200
  ) throw new ProviderRequestError(502, "Stripe did not confirm an expiring Stripe App grant; reconnect");
  payload.expires_in = seconds;
  return account;
}

export async function verifyStripe(credentials: Readonly<Record<string, string>>): Promise<void> {
  if (!credentials.oauthToken) return;
  if (!STRIPE_ACCOUNT_ID.test(credentials.stripeUserId ?? "")) {
    throw new ProviderRequestError(401, "Stripe OAuth requires a complete expiring grant; reconnect");
  }
  const events = await providerJson("https://api.stripe.com/v1/events?limit=1", {
    headers: { authorization: `Basic ${btoa(`${credentials.oauthToken}:`)}` },
    describeError: () => "Stripe refused the connected account",
  });
  if (events.object !== "list" || !Array.isArray(events.data)) {
    throw new ProviderRequestError(502, "Stripe did not confirm event access for this account");
  }
}
