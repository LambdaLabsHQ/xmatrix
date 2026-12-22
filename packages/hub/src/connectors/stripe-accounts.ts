import { AppControlError, type StripeAccountSnapshot, type StripeAccountGrant } from "@xmatrix/db";
import type { Env } from "../types";
import { getChannel } from "../space-reads";
import { record } from "./record";
import { connectorStripeAccountRepository } from "./credentials";
import { oauthClient, refreshOAuthFields } from "./oauth";
import { verifyStripe, STRIPE_ACCOUNT_ID } from "./stripe-oauth";
import { ConnectorRemedy, ProviderRequestError, providerJson } from "./http";

const MAX_ACCOUNT_PAGES = 20;
const ALLOWED_STRIPE_READ_PATH = /^\/v1\/(?:events(?:\/evt_[A-Za-z0-9_]{1,128})?|payment_intents(?:\/pi_[A-Za-z0-9_]{1,128})?|invoices(?:\/in_[A-Za-z0-9_]{1,128})?|subscriptions(?:\/sub_[A-Za-z0-9_]{1,128})?|disputes(?:\/(?:dp|du)_[A-Za-z0-9_]{1,128})?)$/u;

export interface StripeActionCapability {
  accounts(): Promise<string[]>;
  request(accountId: string, path: string): Promise<Record<string, unknown>>;
}

function isAllowedStripeReadPath(path: string): boolean {
  const [pathname, query = "", extra] = path.split("?");
  if (extra !== undefined || !pathname || !ALLOWED_STRIPE_READ_PATH.test(pathname)) return false;
  return !query || ![...new URLSearchParams(query).keys()].some(k => k === "expand" || k.startsWith("expand["));
}

function stripeErrorMessage(payload: Record<string, unknown>): string | undefined {
  const error = record(payload.error);
  return [error.code, error.message].filter((v): v is string => typeof v === "string" && !!v).join(": ").slice(0, 240) || undefined;
}

export function stripeActionCapability(env: Env, input: { spaceId: string; channelId: string; actorUserId: string }): StripeActionCapability {
  const verifyChannel = async () => {
    const { channel } = await getChannel(env, { channelId: input.channelId, principal: { kind: "user", id: input.actorUserId } });
    if (record(channel).spaceId !== input.spaceId) throw new ProviderRequestError(403, "The Stripe Channel access changed");
  };
  return {
    accounts: async () => {
      await verifyChannel();
      const repo = connectorStripeAccountRepository(env);
      if (!await repo.hasAccounts(input.spaceId)) return [];
      const ids: string[] = [];
      let after: string | undefined;
      for (let page = 0; page < MAX_ACCOUNT_PAGES; page++) {
        const batch = await repo.activeAccounts(input.spaceId, after);
        ids.push(...batch);
        if (batch.length < 50) return ids;
        after = batch.at(-1);
      }
      if ((await repo.activeAccounts(input.spaceId, after)).length > 0) {
        throw new ProviderRequestError(502, `Connected Stripe accounts exceed the ${ids.length}-account listing cap; narrow by explicit acct_… ID`);
      }
      return ids;
    },
    request: async (accountId, path) => {
      if (!STRIPE_ACCOUNT_ID.test(accountId)) throw new ProviderRequestError(400, "Name a valid Stripe account ID (acct_…)");
      if (!isAllowedStripeReadPath(path)) throw new ProviderRequestError(403, "This Stripe API endpoint is unavailable");
      await verifyChannel();
      let grant: StripeAccountGrant;
      try {
        grant = await stripeAccountCredentials(env, input.spaceId, accountId);
      } catch (error) {
        if (error instanceof AppControlError && error.code === "credential_changed") {
          throw new ConnectorRemedy(401, `Stripe account ${accountId} is not connected or needs reconnection in Apps → Stripe`, { kind: "reconnect" });
        }
        if (error instanceof AppControlError && error.code === "stripe_refresh_in_progress") throw new ProviderRequestError(503, error.message);
        throw error;
      }
      try {
        return await providerJson(`https://api.stripe.com${path}`, {
          headers: { authorization: `Basic ${btoa(`${grant.accessToken}:`)}` }, describeError: stripeErrorMessage,
        });
      } catch (error) {
        if (error instanceof ProviderRequestError && error.status === 401) {
          await connectorStripeAccountRepository(env).rejectGrant({ spaceId: input.spaceId, accountId, generation: grant.generation });
          throw new ConnectorRemedy(401, `Stripe refused account ${accountId}; reconnect it in Apps → Stripe`, { kind: "reconnect" });
        }
        throw error;
      }
    },
  };
}

export async function connectStripeAccount(env: Env, input: {
  spaceId: string; actorUserId: string; fields: Record<string, string | null>;
  appClientId: string; authorizedAt: number; snapshot: StripeAccountSnapshot;
}) {
  const id = input.fields.stripeUserId;
  if (!id || !STRIPE_ACCOUNT_ID.test(id) || !Number.isSafeInteger(input.authorizedAt)
    || input.authorizedAt > Date.now() || input.authorizedAt < Date.now() - 15 * 60_000) {
    throw new ProviderRequestError(400, "Restart Stripe Connect");
  }
  const values = Object.fromEntries(Object.entries(input.fields).filter((e): e is [string, string] => typeof e[1] === "string"));
  await verifyStripe(values);
  await connectorStripeAccountRepository(env).connect({
    spaceId: input.spaceId, actorUserId: input.actorUserId, snapshot: input.snapshot,
    grant: {
      accountId: id, appClientId: input.appClientId, generation: crypto.randomUUID(), name: id,
      authorizedAt: new Date(input.authorizedAt).toISOString(), accessToken: values.oauthToken!,
      refreshToken: values.oauthRefreshToken!, expiresAt: Number(values.oauthExpiresAt),
    },
  });
}

export async function stripeAccountCredentials(env: Env, spaceId: string, id: string): Promise<StripeAccountGrant> {
  const client = oauthClient(env, "stripe");
  if (!client) throw new ProviderRequestError(503, "Stripe application is unavailable; reconnect later");
  const repo = connectorStripeAccountRepository(env);
  const claim = await repo.claimRefresh({ spaceId, accountId: id, appClientId: client.clientId });
  if (!claim.lease) return claim.grant;
  let next: StripeAccountGrant;
  try {
    const fields = await refreshOAuthFields(env, "stripe", {
      oauthToken: claim.grant.accessToken, oauthRefreshToken: claim.grant.refreshToken,
      oauthExpiresAt: String(claim.grant.expiresAt), stripeUserId: id,
    });
    if (!fields?.oauthToken || !fields.oauthRefreshToken) throw new ProviderRequestError(502, "Stripe did not renew this account");
    next = { ...claim.grant, accessToken: fields.oauthToken, refreshToken: fields.oauthRefreshToken, expiresAt: Number(fields.oauthExpiresAt) };
  } catch (error) {
    const revoked = (error instanceof ConnectorRemedy && error.status === 401)
      || (error instanceof ProviderRequestError && [400, 401].includes(error.status)
        && ["invalid_grant", "invalid_client"].includes(error.providerErrorCode ?? ""));
    if (revoked) await repo.finishRefresh({ spaceId, claim });
    else await repo.releaseRefresh({ spaceId, claim }).catch(() => undefined);
    throw error;
  }
  await repo.finishRefresh({ spaceId, claim, grant: next });
  return next;
}

export async function verifyStripeAccounts(env: Env, spaceId: string): Promise<boolean> {
  const repo = connectorStripeAccountRepository(env);
  if (!await repo.hasAccounts(spaceId)) return false;
  let after: string | undefined, lastError: unknown;
  const deadline = Date.now() + 30_000;
  do {
    const ids = await repo.activeAccounts(spaceId, after);
    for (const id of ids) {
      if (Date.now() >= deadline) throw new ProviderRequestError(503, "Stripe account checks timed out; try Check again");
      let grant: StripeAccountGrant | undefined;
      try {
        grant = await stripeAccountCredentials(env, spaceId, id);
        await verifyStripe({ oauthToken: grant.accessToken, stripeUserId: id });
        return true;
      } catch (error) {
        lastError = error;
        if (grant && error instanceof ProviderRequestError && (error.status === 401 || error.status === 403)) {
          await repo.rejectGrant({ spaceId, accountId: id, generation: grant.generation });
        }
      }
    }
    after = ids.length === 50 ? ids.at(-1) : undefined;
  } while (after);
  throw lastError ?? new ProviderRequestError(401, "Reconnect a Stripe account");
}
