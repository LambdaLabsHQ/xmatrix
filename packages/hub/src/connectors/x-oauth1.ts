import { hmacBytes, lowercaseHex } from "@xmatrix/protocol";
import { metered, type UpstreamMeter } from "../usage-cost-metering";
import { providerJson, ProviderRequestError } from "./http";
import { record } from "./record";

export interface XOAuth1Credentials {
  apiKey: string;
  apiSecret: string;
  accessToken: string;
  accessTokenSecret: string;
}

const X_OPERATIONS: ReadonlyArray<readonly [string, RegExp, string]> = [
  ["POST", /^\/2\/tweets$/u, "posts_create"],
  ["DELETE", /^\/2\/tweets\/\d+$/u, "posts_delete"],
  ["GET", /^\/2\/tweets\/\d+(?:\?|$)/u, "posts_read"],
  ["GET", /^\/2\/users\/\d+\/tweets(?:\?|$)/u, "user_posts_read"],
  ["GET", /^\/2\/users\/me$/u, "users_me"],
  ["POST", /^\/2\/media\/upload\/initialize$/u, "media_initialize"],
  ["POST", /^\/2\/media\/upload\/\d+\/append$/u, "media_append"],
  ["POST", /^\/2\/media\/upload\/\d+\/finalize$/u, "media_finalize"],
  ["GET", /^\/2\/media\/upload\?command=STATUS&/u, "media_status"],
  ["POST", /^\/2\/articles\/draft$/u, "articles_draft"],
  ["POST", /^\/2\/articles\/\d+\/publish$/u, "articles_publish"],
];

const X_ADS_OPERATIONS: ReadonlyArray<readonly [string, RegExp, string]> = [
  ["GET", /^\/12\/accounts(?:\?|$)/u, "ads_accounts_read"],
  ["GET", /^\/12\/accounts\/[A-Za-z0-9]+(?:\/(?:authenticated_user_access|features|promotable_users))?(?:\?|$)/u, "ads_account_meta_read"],
  ["GET", /^\/12\/accounts\/[A-Za-z0-9]+\/funding_instruments(?:\/[^?]+)?(?:\?|$)/u, "ads_funding_read"],
  ["GET", /^\/12\/accounts\/[A-Za-z0-9]+\/campaigns(?:\/[^?]+)?(?:\?|$)/u, "ads_campaigns_read"],
  ["POST", /^\/12\/accounts\/[A-Za-z0-9]+\/campaigns(?:\?|$)/u, "ads_campaigns_write"],
  ["PUT", /^\/12\/accounts\/[A-Za-z0-9]+\/campaigns\/[^?]+(?:\?|$)/u, "ads_campaigns_write"],
  ["DELETE", /^\/12\/accounts\/[A-Za-z0-9]+\/campaigns\/[^?]+(?:\?|$)/u, "ads_campaigns_write"],
  ["GET", /^\/12\/accounts\/[A-Za-z0-9]+\/line_items(?:\/[^?]+)?(?:\?|$)/u, "ads_line_items_read"],
  ["POST", /^\/12\/accounts\/[A-Za-z0-9]+\/line_items(?:\?|$)/u, "ads_line_items_write"],
  ["PUT", /^\/12\/accounts\/[A-Za-z0-9]+\/line_items\/[^?]+(?:\?|$)/u, "ads_line_items_write"],
  ["DELETE", /^\/12\/accounts\/[A-Za-z0-9]+\/line_items\/[^?]+(?:\?|$)/u, "ads_line_items_write"],
  ["GET", /^\/12\/(?:accounts\/[A-Za-z0-9]+\/(?:targeting_criteria|reach_estimate|targeting_suggestions)|targeting_criteria\/)/u, "ads_targeting_read"],
  ["POST", /^\/12\/accounts\/[A-Za-z0-9]+\/targeting_criteria(?:\?|$)/u, "ads_targeting_write"],
  ["PUT", /^\/12\/accounts\/[A-Za-z0-9]+\/targeting_criteria(?:\?|$)/u, "ads_targeting_write"],
  ["DELETE", /^\/12\/accounts\/[A-Za-z0-9]+\/targeting_criteria\/[^?]+(?:\?|$)/u, "ads_targeting_write"],
  ["GET", /^\/12\/accounts\/[A-Za-z0-9]+\/(?:promoted_tweets|promoted_accounts|tweets|tweet_previews|tweet\/preview|draft_tweets|scheduled_tweets|cards|media_library|account_media|preroll_call_to_actions)(?:\/[^?]+)?(?:\?|$)/u, "ads_creatives_read"],
  ["POST", /^\/12\/accounts\/[A-Za-z0-9]+\/(?:promoted_tweets|promoted_accounts|tweet|draft_tweets|scheduled_tweets|cards|media_library|account_media|preroll_call_to_actions)(?:\?|$)/u, "ads_creatives_write"],
  ["PUT", /^\/12\/accounts\/[A-Za-z0-9]+\/(?:draft_tweets|scheduled_tweets|cards|media_library|preroll_call_to_actions)\/[^?]+(?:\?|$)/u, "ads_creatives_write"],
  ["DELETE", /^\/12\/accounts\/[A-Za-z0-9]+\/(?:promoted_tweets|promoted_accounts|draft_tweets|scheduled_tweets|cards|media_library|account_media|preroll_call_to_actions)\/[^?]+(?:\?|$)/u, "ads_creatives_write"],
  ["GET", /^\/12\/accounts\/[A-Za-z0-9]+\/(?:custom_audiences|web_event_tags)(?:\/[^?]+)?(?:\?|$)/u, "ads_audiences_read"],
  ["POST", /^\/12\/accounts\/[A-Za-z0-9]+\/(?:custom_audiences|web_event_tags)(?:\/[^?]+)?(?:\?|$)/u, "ads_audiences_write"],
  ["PUT", /^\/12\/accounts\/[A-Za-z0-9]+\/web_event_tags\/[^?]+(?:\?|$)/u, "ads_audiences_write"],
  ["DELETE", /^\/12\/accounts\/[A-Za-z0-9]+\/(?:custom_audiences|web_event_tags)\/[^?]+(?:\?|$)/u, "ads_audiences_write"],
  ["POST", /^\/12\/batch\/accounts\/[A-Za-z0-9]+\//u, "ads_batch_write"],
  ["GET", /^\/12\/stats\/(?:accounts|jobs\/accounts)\/[A-Za-z0-9]+/u, "ads_stats_read"],
  ["POST", /^\/12\/stats\/jobs\/accounts\/[A-Za-z0-9]+(?:\?|$)/u, "ads_stats_jobs_write"],
  ["DELETE", /^\/12\/stats\/jobs\/accounts\/[A-Za-z0-9]+\/[^?]+(?:\?|$)/u, "ads_stats_jobs_write"],
];

const X_ADS_FORBIDDEN_MESSAGES: Readonly<Record<string, string>> = {
  ACCOUNT_NOT_FOUND: "X Ads ACCOUNT_NOT_FOUND. Check the Ads account ID and the selected user's account access.",
  FUNDING_INSTRUMENT_ACCESS_NOT_ALLOWED: "X Ads FUNDING_INSTRUMENT_ACCESS_NOT_ALLOWED. Check the selected user's billing permissions.",
  ACCOUNT_LOCKED_OUT: "X Ads ACCOUNT_LOCKED_OUT. Check the advertising account status with X.",
  CURRENT_USER_SUSPENDED: "X Ads CURRENT_USER_SUSPENDED. Check the selected user's status with X.",
  UNAUTHORIZED_CLIENT_APPLICATION: "X Ads UNAUTHORIZED_CLIENT_APPLICATION. Verify Standard Ads API approval for this "
    + "App. For a pre-approval token, regenerate the user token pair and use Apps → X → Update keys.",
};

const X_ERROR_MESSAGES: Readonly<Record<number, string>> = {
  401: "X rejected the OAuth 1.0a keys; check or regenerate your X Developer App keys",
  402: "X rejected the request due to insufficient X Developer API credits",
  403: "X refused this request (403); verify your X App has Read and write permissions set BEFORE generating the Access "
    + "Token, and check API credits or plan access",
  429: "X rate-limited this request; try again shortly",
};

const percentEncode = (value: string) =>
  encodeURIComponent(value).replace(/[!'()*]/gu, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`);

const matchOp = (table: ReadonlyArray<readonly [string, RegExp, string]>, method: string, path: string, fallback: string) =>
  table.find(([verb, pattern]) => verb === method && pattern.test(path))?.[2] ?? fallback;

export async function xOAuth1Header(
  credentials: XOAuth1Credentials,
  method: string,
  fullUrl: string,
  options?: { nonce?: string; timestamp?: string },
): Promise<string> {
  const parsed = new URL(fullUrl);
  const nonceBytes = new Uint8Array(16);
  if (!options?.nonce) crypto.getRandomValues(nonceBytes);
  const oauthParams: Record<string, string> = {
    oauth_consumer_key: credentials.apiKey,
    oauth_nonce: options?.nonce ?? lowercaseHex(nonceBytes),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: options?.timestamp ?? String(Math.floor(Date.now() / 1000)),
    oauth_token: credentials.accessToken,
    oauth_version: "1.0",
  };
  const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const collected: Array<[string, string]> = [
    ...[...parsed.searchParams.entries()].map(([k, v]): [string, string] => [percentEncode(k), percentEncode(v)]),
    ...Object.entries(oauthParams).map(([k, v]): [string, string] => [percentEncode(k), percentEncode(v)]),
  ].sort((a, b) => cmp(a[0], b[0]) || cmp(a[1], b[1]));
  const baseString = `${method.toUpperCase()}&${percentEncode(`${parsed.origin}${parsed.pathname}`)}&${
    percentEncode(collected.map(([k, v]) => `${k}=${v}`).join("&"))}`;
  const signingKey = `${percentEncode(credentials.apiSecret)}&${percentEncode(credentials.accessTokenSecret)}`;
  const sigBytes = await hmacBytes("SHA-1", signingKey, baseString);
  const signature = btoa(String.fromCharCode(...sigBytes));
  const headerParams: Array<[string, string]> = [
    ...Object.entries(oauthParams),
    ["oauth_signature", signature] as [string, string],
  ].sort((a, b) => cmp(a[0], b[0]));
  return `OAuth ${headerParams.map(([k, v]) => `${percentEncode(k)}="${percentEncode(v)}"`).join(", ")}`;
}

function describeXAdsError(status: number, code: unknown, parameter: unknown): string {
  if (status === 401) {
    return "X Ads API rejected the OAuth 1.0a keys (401); after X Ads API approval, regenerate your Access Token & Secret in X Developer Console and update Apps → X";
  }
  if (status === 403) {
    return (typeof code === "string" && X_ADS_FORBIDDEN_MESSAGES[code]) ||
      "X Ads API refused this request. Check Standard Ads API approval, ad account access and whether the user token was generated after approval.";
  }
  if (status === 429) return "X Ads API rate-limited this request; try again shortly";
  const safeCode = typeof code === "string" && /^[A-Z0-9_]{1,64}$/u.test(code) ? code : undefined;
  const safeParam = typeof parameter === "string" && /^[A-Za-z0-9_.[\]]{1,64}$/u.test(parameter) ? parameter : undefined;
  const detail = safeCode ? ` (${safeCode}${safeParam ? ` on ${safeParam}` : ""})` : "";
  return `X Ads API rejected the request${detail}; check your Ad Account ID, parameters, date window (max 7 days for sync stats), and Ads API access`;
}

async function signedXJson(
  origin: "https://api.x.com" | "https://ads-api.x.com",
  path: string,
  credentials: XOAuth1Credentials,
  init: Parameters<typeof providerJson>[1] = {},
  operation: string,
  errorText: (status: number, code: unknown, parameter: unknown) => string,
  meter?: UpstreamMeter,
) {
  const method = (init.method ?? "GET").toUpperCase();
  const fullUrl = `${origin}${path}`;
  const authorization = await xOAuth1Header(credentials, method, fullUrl);
  return metered(meter, "x", operation, async () => {
    let code: unknown;
    let parameter: unknown;
    try {
      return await providerJson(fullUrl, {
        ...init, method, headers: { ...init.headers, authorization },
        describeError: (payload) => {
          if (Array.isArray(payload.errors)) {
            const first = record(payload.errors[0]);
            code = first.code;
            parameter = first.parameter;
          }
          return "X rejected the request";
        },
      });
    } catch (error) {
      if (error instanceof ProviderRequestError && error.failureKind === "http_status") {
        throw new ProviderRequestError(error.status, `X returned ${error.status}: ${errorText(error.status, code, parameter)}`, error.failureKind, error.retryAfterMs);
      }
      throw error;
    }
  });
}

export function xProviderJson(path: string, credentials: XOAuth1Credentials, init?: Parameters<typeof providerJson>[1], meter?: UpstreamMeter) {
  const op = matchOp(X_OPERATIONS, (init?.method ?? "GET").toUpperCase(), path, "other");
  return signedXJson(
    "https://api.x.com", path, credentials, init, op,
    (status) => X_ERROR_MESSAGES[status] ?? "X rejected the request; check your X Developer App keys, API balance, and endpoint access",
    meter,
  );
}

export function xAdsProviderJson(path: string, credentials: XOAuth1Credentials, init?: Parameters<typeof providerJson>[1], meter?: UpstreamMeter) {
  const op = matchOp(X_ADS_OPERATIONS, (init?.method ?? "GET").toUpperCase(), path, "ads_other");
  return signedXJson("https://ads-api.x.com", path, credentials, init, op, describeXAdsError, meter);
}

export async function verifyXCredentials(
  credentials: XOAuth1Credentials,
  expectedAccountId?: string,
  meter?: UpstreamMeter,
): Promise<{ id: string; username: string }> {
  const profile = record((await xProviderJson("/2/users/me", credentials, {}, meter)).data);
  if (typeof profile.id !== "string" || !/^[1-9][0-9]{0,19}$/u.test(profile.id) ||
      typeof profile.username !== "string" || !/^[A-Za-z0-9_]{1,15}$/u.test(profile.username)) {
    throw new ProviderRequestError(502, "X did not confirm the connected account");
  }
  if (expectedAccountId !== undefined && profile.id !== expectedAccountId) {
    throw new ProviderRequestError(409, `These keys belong to @${profile.username}, not the selected X account`);
  }
  return { id: profile.id, username: profile.username };
}
