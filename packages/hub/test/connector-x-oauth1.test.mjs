import assert from "node:assert/strict";
import crypto from "node:crypto";
import { test } from "node:test";

import { oauthClient } from "../src/connectors/oauth.ts";
import { parseXAccountInventory, parseXAccounts, validateXOAuth1Credentials, xAccountFields } from "../src/connectors/x-accounts.ts";
import { verifyXCredentials, xAdsProviderJson, xOAuth1Header, xProviderJson } from "../src/connectors/x-oauth1.ts";
import { withProviderResponses } from "./support/fetch-responses.mjs";

const CREDS = {
  apiKey: "consumer-key-123",
  apiSecret: "consumer-secret-!*'()",
  accessToken: "access-token-456",
  accessTokenSecret: "access-secret-789",
};

function rfc3986(value) {
  return encodeURIComponent(value).replace(/[!'()*]/gu, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

test("xOAuth1Header produces RFC 5849 HMAC-SHA1 signatures including query params and excluding JSON bodies", async () => {
  const url = "https://api.x.com/2/users/2244994945/tweets?max_results=10&tweet.fields=author_id,created_at";
  const nonce = "0123456789abcdef0123456789abcdef";
  const timestamp = "1700000000";
  const header = await xOAuth1Header(CREDS, "GET", url, { nonce, timestamp });
  assert.ok(header.startsWith("OAuth "));
  assert.ok(!header.includes(CREDS.apiSecret));
  assert.ok(!header.includes(CREDS.accessTokenSecret));

  const pairs = [
    ["max_results", "10"],
    ["oauth_consumer_key", CREDS.apiKey],
    ["oauth_nonce", nonce],
    ["oauth_signature_method", "HMAC-SHA1"],
    ["oauth_timestamp", timestamp],
    ["oauth_token", CREDS.accessToken],
    ["oauth_version", "1.0"],
    ["tweet.fields", "author_id,created_at"],
  ]
    .map(([k, v]) => [rfc3986(k), rfc3986(v)])
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const baseString = `GET&${rfc3986("https://api.x.com/2/users/2244994945/tweets")}&${rfc3986(pairs)}`;
  const signingKey = `${rfc3986(CREDS.apiSecret)}&${rfc3986(CREDS.accessTokenSecret)}`;
  const expectedSig = crypto.createHmac("sha1", signingKey).update(baseString).digest("base64");
  assert.ok(header.includes(`oauth_signature="${rfc3986(expectedSig)}"`));
});

test("X connector no longer exposes a shared hosted OAuth 2.0 client", () => {
  const env = { CONNECTOR_X_CLIENT_ID: "legacy-id", CONNECTOR_X_CLIENT_SECRET: "legacy-secret" };
  assert.equal(oauthClient(env, "x"), undefined);
});

test("validateXOAuth1Credentials trims valid keys and rejects empty or invalid values", () => {
  assert.deepEqual(
    validateXOAuth1Credentials({
      apiKey: " k1 ",
      apiSecret: " s1 ",
      accessToken: " t1 ",
      accessTokenSecret: " ts1 ",
    }),
    { apiKey: "k1", apiSecret: "s1", accessToken: "t1", accessTokenSecret: "ts1" },
  );
  assert.throws(() => validateXOAuth1Credentials({ apiKey: "k1", apiSecret: "", accessToken: "t1", accessTokenSecret: "ts1" }),
    (err) => err.status === 400);
  assert.throws(() => validateXOAuth1Credentials({ apiKey: "has space", apiSecret: "s1", accessToken: "t1", accessTokenSecret: "ts1" }),
    (err) => err.status === 400);
});

test("parseXAccounts reads BYO OAuth 1.0a grants, ignores retired OAuth 2.0 entries, and fails closed on corruption", () => {
  const valid = {
    id: "2673673434",
    username: "Danniel_hu",
    generation: "11111111-1111-4111-8111-111111111111",
    ownerUserId: "user-1",
    ...CREDS,
  };
  const retiredOAuth2 = {
    id: "2099857942833229824",
    username: "xMatrix_hq",
    generation: "22222222-2222-4222-8222-222222222222",
    ownerUserId: "user-1",
    clientId: "old-company-app",
    accessToken: "old-access",
    refreshToken: "old-refresh",
    expiresAt: Date.now() + 3600_000,
    scopes: "tweet.read tweet.write",
  };
  assert.deepEqual(parseXAccounts(xAccountFields([valid]).accounts ?? undefined), [valid]);
  assert.deepEqual(parseXAccounts(JSON.stringify([retiredOAuth2])), []);
  assert.deepEqual(parseXAccounts(JSON.stringify([retiredOAuth2, valid])), [valid]);
  assert.deepEqual(parseXAccountInventory(JSON.stringify([retiredOAuth2, valid])), {
    accounts: [valid],
    retired: [{ id: "2099857942833229824", username: "xMatrix_hq", ownerUserId: "user-1" }],
  });
  assert.deepEqual(parseXAccountInventory(JSON.stringify([retiredOAuth2])), {
    accounts: [],
    retired: [{ id: "2099857942833229824", username: "xMatrix_hq", ownerUserId: "user-1" }],
  });
  assert.throws(() => parseXAccounts("not-json"), (err) => err.status === 409);
  assert.throws(() => parseXAccounts(JSON.stringify([{ ...valid, apiSecret: "" }])), (err) => err.status === 409);
  assert.throws(() => parseXAccounts(JSON.stringify([valid, valid])), (err) => err.status === 409);
  assert.throws(() => parseXAccountInventory(JSON.stringify([valid, { ...retiredOAuth2, id: valid.id }])), (err) => err.status === 409);
});

test("verifyXCredentials checks /2/users/me with OAuth 1.0a, enforces expectedAccountId, and scrubs secrets on errors", async () => {
  const { result, calls } = await withProviderResponses(
    [{ body: { data: { id: "2673673434", username: "Danniel_hu" } } }],
    () => verifyXCredentials(CREDS, "2673673434"),
  );
  assert.deepEqual(result, { id: "2673673434", username: "Danniel_hu" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.x.com/2/users/me");
  assert.ok(calls[0].headers.get("authorization")?.startsWith("OAuth "));

  await withProviderResponses(
    [{ body: { data: { id: "999999", username: "other_handle" } } }],
    () => assert.rejects(
      verifyXCredentials(CREDS, "2673673434"),
      (err) => err.status === 409 && /@other_handle/u.test(err.message),
    ),
  );

  await withProviderResponses(
    [{ status: 403, body: { detail: "Forbidden", secretLeak: CREDS.apiSecret } }],
    () => assert.rejects(
      xProviderJson("/2/tweets", CREDS, { method: "POST", json: { text: "hello" } }),
      (err) => err.status === 403 && /Read and write/u.test(err.message) && !err.message.includes(CREDS.apiSecret),
    ),
  );
});

test("xAdsProviderJson signs https://ads-api.x.com/12 requests with OAuth 1.0a and scrubs secrets on Ads API errors", async () => {
  const { result, calls } = await withProviderResponses(
    [{ body: { data: [{ id: "18ce55xxmpl", name: "xMatrix" }] } }],
    () => xAdsProviderJson("/12/accounts?count=50", CREDS),
  );
  assert.deepEqual(result, { data: [{ id: "18ce55xxmpl", name: "xMatrix" }] });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://ads-api.x.com/12/accounts?count=50");
  assert.ok(calls[0].headers.get("authorization")?.startsWith("OAuth "));

  await withProviderResponses(
    [{ status: 403, body: { errors: [{ code: "UNAUTHORIZED_ACCESS", secretLeak: CREDS.accessTokenSecret }] } }],
    () => assert.rejects(
      xAdsProviderJson("/12/accounts/18ce55xxmpl/campaigns?with_deleted=false&count=50", CREDS),
      (err) => err.status === 403 && /Standard Ads API/u.test(err.message) && !err.message.includes(CREDS.accessTokenSecret),
    ),
  );
});
