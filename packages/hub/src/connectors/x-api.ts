import type { PostgresAppCredentialRepository, ResolvedAppCredentials } from "@xmatrix/db";
import type { Env } from "../types";
import { upstreamMeter } from "../usage-cost-metering";
import { getChannel } from "../space-reads";
import { record } from "./record";
import { connectorCredentialRepository } from "./credentials";
import { ConnectorRemedy, ProviderRequestError } from "./http";
import { parseXAccountInventory, parseXAccounts, retryXCredentialWrite, xAccountFields, type XAccount, type XAccountView, type XActionCapability, type XAdsMethod } from "./x-accounts";
import { xAdsProviderJson, xProviderJson } from "./x-oauth1";

type Store = Pick<PostgresAppCredentialRepository, "resolve" | "put">;
const view = ({ id, username, generation }: XAccount): XAccountView => ({ id, username, generation });

function selected(stored: ResolvedAppCredentials | null, account: XAccountView): XAccount {
  const found = parseXAccounts(stored?.values.accounts).find(a => a.id === account.id && a.generation === account.generation);
  if (!found) throw new ProviderRequestError(409, "The X account was disconnected or updated; create a new request");
  return found;
}

/** A bounded CAS merge preserves other accounts and fences disconnect/recreate and key rotation. */
async function updateAccount(store: Store, spaceId: string, account: XAccountView,
  change: (account: XAccount) => XAccount): Promise<XAccount> {
  return retryXCredentialWrite(async () => {
    const stored = await store.resolve({ requestId: crypto.randomUUID(), spaceId, providerId: "x" });
    const current = selected(stored, account);
    const next = change(current);
    if (next === current) return current;
    await store.put({ requestId: crypto.randomUUID(), spaceId, providerId: "x", actorUserId: "hub:x-account-status",
      fields: xAccountFields(parseXAccounts(stored!.values.accounts).map(a => a.id === current.id ? next : a)),
      policy: { allowed: ["accounts"] }, at: new Date().toISOString(), asHub: true,
      expectedVersion: stored!.version, expectedGrant: stored! });
    return next;
  });
}

function allowedPath(account: XAccountView, method: "GET" | "POST" | "DELETE", path: string): boolean {
  if (method === "DELETE") return /^\/2\/tweets\/[1-9][0-9]{0,19}$/u.test(path);
  if (method === "POST") return path === "/2/tweets" || path === "/2/media/upload/initialize" ||
    /^\/2\/media\/upload\/[1-9][0-9]{0,19}\/(?:append|finalize)$/u.test(path) ||
    path === "/2/articles/draft" || /^\/2\/articles\/[1-9][0-9]{0,19}\/publish$/u.test(path);
  return path === "/2/users/me" ||
    /^\/2\/tweets\/[1-9][0-9]{0,19}\?tweet\.fields=author_id,created_at(?:,public_metrics)?$/u.test(path) ||
    path === `/2/users/${account.id}/tweets?max_results=10&tweet.fields=author_id,created_at` ||
    path === `/2/users/${account.id}/tweets?max_results=10&tweet.fields=author_id,created_at,public_metrics` ||
    /^\/2\/media\/upload\?command=STATUS&media_id=[1-9][0-9]{0,19}$/u.test(path);
}

const ADS_ACCOUNT_ID = "[A-Za-z0-9]{1,32}";
const ADS_ENTITY_ID = "[A-Za-z0-9_-]{1,64}";
const ADS_BATCH_ENTITY = "(?:campaigns|line_items|targeting_criteria|promoted_tweets|media_library)";
const ADS_TARGETING_REF = "(?:locations|interests|languages|platforms|platform_versions|devices|network_operators|conversations|app_store_categories|events|tv_shows|tv_markets|behaviors|behavior_taxonomies|content_categories)";

const ADS_ALLOWED_PATHS: Readonly<Record<XAdsMethod, readonly RegExp[]>> = {
  GET: [
    /^\/12\/accounts$/u,
    new RegExp(`^/12/accounts/${ADS_ACCOUNT_ID}$`, "u"),
    new RegExp(`^/12/accounts/${ADS_ACCOUNT_ID}/(?:authenticated_user_access|features|promotable_users|funding_instruments|campaigns|line_items|targeting_criteria|promoted_tweets|promoted_accounts|tweets|tweet_previews|tweet/preview|draft_tweets|scheduled_tweets|cards|cards/all|media_library|account_media|preroll_call_to_actions|custom_audiences|web_event_tags|reach_estimate|targeting_suggestions)$`, "u"),
    new RegExp(`^/12/accounts/${ADS_ACCOUNT_ID}/(?:funding_instruments|campaigns|line_items|targeting_criteria|promoted_tweets|promoted_accounts|tweet/preview|draft_tweets|scheduled_tweets|cards|media_library|account_media|preroll_call_to_actions|custom_audiences|web_event_tags)/${ADS_ENTITY_ID}$`, "u"),
    new RegExp(`^/12/accounts/${ADS_ACCOUNT_ID}/custom_audiences/${ADS_ENTITY_ID}/permissions$`, "u"),
    new RegExp(`^/12/targeting_criteria/${ADS_TARGETING_REF}$`, "u"),
    new RegExp(`^/12/stats/accounts/${ADS_ACCOUNT_ID}(?:/active_entities)?$`, "u"),
    new RegExp(`^/12/stats/jobs/accounts/${ADS_ACCOUNT_ID}$`, "u"),
  ],
  POST: [
    new RegExp(`^/12/accounts/${ADS_ACCOUNT_ID}/(?:campaigns|line_items|targeting_criteria|promoted_tweets|promoted_accounts|tweet|draft_tweets|scheduled_tweets|cards|media_library|account_media|preroll_call_to_actions|custom_audiences|web_event_tags)$`, "u"),
    new RegExp(`^/12/accounts/${ADS_ACCOUNT_ID}/custom_audiences/${ADS_ENTITY_ID}/users$`, "u"),
    new RegExp(`^/12/batch/accounts/${ADS_ACCOUNT_ID}/${ADS_BATCH_ENTITY}$`, "u"),
    new RegExp(`^/12/stats/jobs/accounts/${ADS_ACCOUNT_ID}$`, "u"),
  ],
  PUT: [
    new RegExp(`^/12/accounts/${ADS_ACCOUNT_ID}/targeting_criteria$`, "u"),
    new RegExp(`^/12/accounts/${ADS_ACCOUNT_ID}/(?:campaigns|line_items|draft_tweets|scheduled_tweets|cards|media_library|preroll_call_to_actions|web_event_tags)/${ADS_ENTITY_ID}$`, "u"),
  ],
  DELETE: [
    new RegExp(`^/12/accounts/${ADS_ACCOUNT_ID}/(?:campaigns|line_items|targeting_criteria|promoted_tweets|promoted_accounts|draft_tweets|scheduled_tweets|cards|media_library|account_media|preroll_call_to_actions|custom_audiences|web_event_tags)/${ADS_ENTITY_ID}$`, "u"),
    new RegExp(`^/12/stats/jobs/accounts/${ADS_ACCOUNT_ID}/${ADS_ENTITY_ID}$`, "u"),
  ],
};

export function allowedAdsPath(method: string, path: string): boolean {
  if (!Object.hasOwn(ADS_ALLOWED_PATHS, method)) return false;
  if (!path.startsWith("/12/") || path.length > 4_096 || /[\p{Cc}#]/u.test(path) || path.includes("//") || path.includes("..")) {
    return false;
  }
  const qIndex = path.indexOf("?");
  if (qIndex !== -1 && path.indexOf("?", qIndex + 1) !== -1) return false;
  const pathname = qIndex === -1 ? path : path.slice(0, qIndex);
  return ADS_ALLOWED_PATHS[method as XAdsMethod].some(pattern => pattern.test(pathname));
}

export function xActionCapability(env: Env, input: { spaceId: string; channelId: string; actorUserId: string;
  action: string; authorizeWrite: () => Promise<void> }): XActionCapability {
  const store = connectorCredentialRepository(env);
  const live = async () => {
    const { channel } = await getChannel(env, { channelId: input.channelId, principal: { kind: "user", id: input.actorUserId } });
    if (record(channel).spaceId !== input.spaceId) throw new ProviderRequestError(403, "The X Channel access changed");
    const stored = await store.resolve({ requestId: crypto.randomUUID(), spaceId: input.spaceId, providerId: "x" });
    if (stored?.status !== "configured") throw new ProviderRequestError(409, "Connect an X account in Apps → X first");
    return stored;
  };
  const meter = upstreamMeter(env, { spaceId: input.spaceId, connector: "x", action: input.action });
  const resolveOwnedAccount = async (account: XAccountView): Promise<XAccount> => {
    const current = selected(await live(), account);
    if (current.ownerUserId !== input.actorUserId) throw new ProviderRequestError(403, "This X account belongs to another member");
    if (current.needsReconnect) {
      throw new ConnectorRemedy(401, "Update this X account's OAuth 1.0a keys in Apps → X before using it", { kind: "reconnect" });
    }
    return current;
  };
  return {
    accounts: async () => parseXAccounts((await live()).values.accounts).filter(a => a.ownerUserId === input.actorUserId).map(view),
    retiredAccounts: async () => parseXAccountInventory((await live()).values.accounts).retired
      .filter(a => a.ownerUserId === input.actorUserId)
      .map(({ id, username }) => ({ id, username })),
    request: async (account, method, path, body) => {
      if (!allowedPath(account, method, path)) throw new ProviderRequestError(403, "This X API endpoint is unavailable");
      if (method === "POST" || method === "DELETE") await input.authorizeWrite();
      const current = await resolveOwnedAccount(account);
      try {
        return await xProviderJson(path, current, { method, ...(body ? { json: body } : {}) }, meter);
      } catch (error) {
        if (error instanceof ProviderRequestError && error.status === 401) {
          await updateAccount(store, input.spaceId, account, a => ({ ...a, needsReconnect: true }));
        }
        throw error;
      }
    },
    adsRequest: async (account, method, path, body) => {
      if (!allowedAdsPath(method, path)) throw new ProviderRequestError(403, "This X Ads API endpoint is unavailable");
      if (method !== "GET") await input.authorizeWrite();
      const current = await resolveOwnedAccount(account);
      // Do not flip needsReconnect on ads-api.x.com 401/403: ordinary X posting
      // keys remain valid even when an account lacks X Ads API access.
      return xAdsProviderJson(path, current, { method, ...(body !== undefined ? { json: body } : {}) }, meter);
    },
  };
}

/** Check verifies each connected account with its own BYO OAuth 1.0a keys. */
export async function verifyXConnection(env: Env, spaceId: string): Promise<void> {
  const store = connectorCredentialRepository(env);
  const stored = await store.resolve({ requestId: crypto.randomUUID(), spaceId, providerId: "x" });
  const { accounts, retired } = parseXAccountInventory(stored?.values.accounts);
  if (!accounts.length) {
    if (retired.length) {
      throw new ConnectorRemedy(401,
        "Retired OAuth 2.0 X accounts were found; reconnect each account with its X Developer App OAuth 1.0a keys in Apps → X",
        { kind: "reconnect" });
    }
    throw new ConnectorRemedy(401, "Add an X account with your X Developer App OAuth 1.0a keys first", { kind: "reconnect" });
  }
  let working = 0, failure: unknown;
  for (const account of accounts) {
    const meter = upstreamMeter(env, { spaceId, connector: "x", action: "verify" });
    try {
      const result = record((await xProviderJson("/2/users/me", account, {}, meter)).data);
      if (result.id !== account.id) throw new ProviderRequestError(401, "X did not confirm the selected account");
      if (account.needsReconnect) {
        await updateAccount(store, spaceId, account, ({ needsReconnect: _drop, ...kept }) => kept);
      }
      working++;
    } catch (error) {
      failure = error;
      if (error instanceof ProviderRequestError && error.status === 401) {
        await updateAccount(store, spaceId, account, a => ({ ...a, needsReconnect: true }));
      }
    }
  }
  if (!working) {
    throw new ProviderRequestError(
      failure instanceof ProviderRequestError ? failure.status : 502,
      failure instanceof Error ? failure.message : "X check failed",
    );
  }
}
