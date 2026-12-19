import { hmacBytes, lowercaseHex } from "@xmatrix/protocol";
import { metered, type UpstreamMeter } from "../usage-cost-metering";
import { record } from "./command-support";
import { providerJson, ProviderRequestError } from "./http";

export interface XOAuth1Credentials {
  apiKey: string;
  apiSecret: string;
  accessToken: string;
  accessTokenSecret: string;
}

/** The X API operations the Hub calls, by method and path; ids never become labels. */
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
  ["GET", /^\/12\/accounts\/[A-Za-z0-9]+\/campaigns(?:\?|$)/u, "ads_campaigns_read"],
  ["GET", /^\/12\/accounts\/[A-Za-z0-9]+\/line_items(?:\?|$)/u, "ads_line_items_read"],
  ["GET", /^\/12\/accounts\/[A-Za-z0-9]+\/funding_instruments(?:\?|$)/u, "ads_funding_read"],
  ["GET", /^\/12\/stats\/accounts\/[A-Za-z0-9]+(?:\?|$)/u, "ads_stats_read"],
];

function xOperation(method: string, path: string): string {
  return X_OPERATIONS.find(([verb, pattern]) => verb === method && pattern.test(path))?.[2] ?? "other";
}

function xAdsOperation(method: string, path: string): string {
  return X_ADS_OPERATIONS.find(([verb, pattern]) => verb === method && pattern.test(path))?.[2] ?? "ads_other";
}

function percentEncode(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/gu, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

function randomNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return lowercaseHex(bytes);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary);
}

/** RFC 5849 OAuth 1.0a HMAC-SHA1 Authorization header for JSON and query-parameter X API v2 requests. */
export async function xOAuth1Header(
  credentials: XOAuth1Credentials,
  method: string,
  fullUrl: string,
  options?: { nonce?: string; timestamp?: string },
): Promise<string> {
  const parsed = new URL(fullUrl);
  const baseUrl = `${parsed.origin}${parsed.pathname}`;
  const oauthParams: Record<string, string> = {
    oauth_consumer_key: credentials.apiKey,
    oauth_nonce: options?.nonce ?? randomNonce(),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: options?.timestamp ?? String(Math.floor(Date.now() / 1000)),
    oauth_token: credentials.accessToken,
    oauth_version: "1.0",
  };
  const collected: Array<[string, string]> = [];
  for (const [key, value] of parsed.searchParams.entries()) {
    collected.push([percentEncode(key), percentEncode(value)]);
  }
  for (const [key, value] of Object.entries(oauthParams)) {
    collected.push([percentEncode(key), percentEncode(value)]);
  }
  collected.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  const paramString = collected.map(([key, value]) => `${key}=${value}`).join("&");
  const baseString = `${method.toUpperCase()}&${percentEncode(baseUrl)}&${percentEncode(paramString)}`;
  const signingKey = `${percentEncode(credentials.apiSecret)}&${percentEncode(credentials.accessTokenSecret)}`;
  const signatureBytes = await hmacBytes("SHA-1", signingKey, baseString);
  const headerParams: Array<[string, string]> = [
    ...Object.entries(oauthParams),
    ["oauth_signature", bytesToBase64(signatureBytes)] as [string, string],
  ].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return `OAuth ${headerParams.map(([key, value]) => `${percentEncode(key)}="${percentEncode(value)}"`).join(", ")}`;
}

function describeXError(status: number): string {
  if (status === 401) return "X rejected the OAuth 1.0a keys; check or regenerate your X Developer App keys";
  if (status === 402) return "X rejected the request due to insufficient X Developer API credits";
  if (status === 403) {
    return "X refused this request (403); verify your X App has Read and write permissions set BEFORE generating the Access Token, and check API credits or plan access";
  }
  if (status === 429) return "X rate-limited this request; try again shortly";
  return "X rejected the request; check your X Developer App keys, API balance, and endpoint access";
}

function describeXAdsError(status: number, code: unknown): string {
  if (status === 401) {
    return "X Ads API rejected the OAuth 1.0a keys (401); after X Ads API approval, regenerate your Access Token & Secret in X Developer Console and update Apps → X";
  }
  if (status === 403) {
    // Only return fixed guidance. X error messages and unrecognized codes can contain private data.
    switch (code) {
      case "ACCOUNT_NOT_FOUND":
        return "X Ads ACCOUNT_NOT_FOUND. Check the Ads account ID and the selected user's account access.";
      case "FUNDING_INSTRUMENT_ACCESS_NOT_ALLOWED":
        return "X Ads FUNDING_INSTRUMENT_ACCESS_NOT_ALLOWED. Check the selected user's billing permissions.";
      case "ACCOUNT_LOCKED_OUT":
        return "X Ads ACCOUNT_LOCKED_OUT. Check the advertising account status with X.";
      case "CURRENT_USER_SUSPENDED":
        return "X Ads CURRENT_USER_SUSPENDED. Check the selected user's status with X.";
      case "UNAUTHORIZED_CLIENT_APPLICATION":
        return "X Ads UNAUTHORIZED_CLIENT_APPLICATION. Verify Standard Ads API approval for this App. For a pre-approval token, regenerate the user token pair and use Apps → X → Update keys.";
      default:
        return "X Ads API refused this request. Check Standard Ads API approval, ad account access and whether the user token was generated after approval.";
    }
  }
  if (status === 429) return "X Ads API rate-limited this request; try again shortly";
  return "X Ads API rejected the request; check your Ad Account ID, date window (max 7 days for sync stats), and Ads API access";
}

async function signedXJson(
  origin: "https://api.x.com" | "https://ads-api.x.com",
  path: string,
  credentials: XOAuth1Credentials,
  init: Parameters<typeof providerJson>[1] = {},
  operation: string,
  errorText: (status: number, code: unknown) => string,
  meter?: UpstreamMeter,
) {
  const method = (init.method ?? "GET").toUpperCase();
  const fullUrl = `${origin}${path}`;
  const authorization = await xOAuth1Header(credentials, method, fullUrl);
  return metered(meter, "x", operation, async () => {
    let code: unknown;
    try {
      return await providerJson(fullUrl, {
        ...init,
        method,
        headers: { ...init.headers, authorization },
        describeError: payload => {
          if (Array.isArray(payload.errors)) code = record(payload.errors[0]).code;
          return "X rejected the request";
        },
      });
    } catch (error) {
      if (error instanceof ProviderRequestError && error.failureKind === "http_status") {
        throw new ProviderRequestError(error.status, `X returned ${error.status}: ${errorText(error.status, code)}`, error.failureKind, error.retryAfterMs);
      }
      throw error;
    }
  });
}

/**
 * Signed X API v2 call using the account's own BYO OAuth 1.0a Developer App keys.
 * Every call bills the user's own X Developer account; Hub meters only anonymous operation counts.
 */
export function xProviderJson(path: string, credentials: XOAuth1Credentials,
  init?: Parameters<typeof providerJson>[1], meter?: UpstreamMeter) {
  return signedXJson("https://api.x.com", path, credentials, init, xOperation((init?.method ?? "GET").toUpperCase(), path), describeXError, meter);
}

/**
 * Signed X Ads API v12 read call using the account's own BYO OAuth 1.0a Developer App keys.
 * Targets `https://ads-api.x.com` without mutating ordinary X posting account state on Ads 401/403.
 */
export function xAdsProviderJson(path: string, credentials: XOAuth1Credentials,
  init?: Parameters<typeof providerJson>[1], meter?: UpstreamMeter) {
  return signedXJson("https://ads-api.x.com", path, credentials, init, xAdsOperation((init?.method ?? "GET").toUpperCase(), path), describeXAdsError, meter);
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
