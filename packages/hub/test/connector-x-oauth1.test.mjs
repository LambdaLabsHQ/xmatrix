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

test("renewing a user token binds the saved app to its owner and generation through verification and commit", async () => {
  const { compileCommonJsSourceModule } = await import("./support/commonjs-source-module.mjs");
  const load = await compileCommonJsSourceModule(new URL("../src/connectors/x-accounts.ts", import.meta.url));
  const owner = { id: "123", username: "example", ownerUserId: "alice", generation: crypto.randomUUID(), ...CREDS };
  const peer = { ...owner, id: "456", username: "peer", ownerUserId: "bob", generation: crypto.randomUUID(), apiKey: "other" };
  let stored = { version: 1, connectionVersion: 5, connectionGeneration: "installation", values: xAccountFields([owner, peer]) };
  let writes = 0;
  const repo = {
    authorizeAdmin: async () => {},
    resolveForAdmin: async () => stored,
    put: async ({ expectedGrant, fields }) => {
      assert.equal(expectedGrant.version, stored.version);
      assert.equal(expectedGrant.connectionGeneration, "installation");
      stored = { ...stored, version: stored.version + 1, values: fields };
      writes++;
    },
  };
  const deps = {
    "@xmatrix/db": await import("@xmatrix/db"),
    "../apps": { getAppConnection: async () => ({}) },
    "../postgres-error-classification": await import("../src/postgres-error-classification.ts"),
    "../usage-cost-metering": { upstreamMeter: () => undefined },
    "./account-list": await import("../src/connectors/account-list.ts"),
    "./credentials": { connectorCredentialRepository: () => repo },
    "./http": await import("../src/connectors/http.ts"),
    "./x-oauth1": await import("../src/connectors/x-oauth1.ts"),
  };
  const { connectXAccount } = load(name => { assert.ok(deps[name], name); return deps[name]; });
  const input = { spaceId: "s", actorUserId: "alice", expectedAccountId: owner.id, expectedGeneration: owner.generation,
    credentials: { accessToken: "new-token", accessTokenSecret: "new-secret" } };
  await withProviderResponses([], async () => {
    for (const change of [
      { actorUserId: "bob" }, { expectedGeneration: crypto.randomUUID() }, { expectedGeneration: undefined },
      { expectedAccountId: undefined }, { credentials: { ...input.credentials, apiSecret: "half" } },
    ]) {
      await assert.rejects(connectXAccount({}, { ...input, ...change }), err => [400, 403, 409].includes(err.status));
    }
  });
  const response = { body: { data: { id: "123", username: "renamed" } } };
  await withProviderResponses([{ body: { data: { id: "789", username: "different" } } }],
    () => assert.rejects(connectXAccount({}, input), err => err.status === 409));
  const read = repo.resolveForAdmin;
  let reads = 0;
  repo.resolveForAdmin = async () => ++reads === 1 ? stored : { ...stored, values: xAccountFields([peer]) };
  await withProviderResponses([response], () => assert.rejects(connectXAccount({}, input), err => err.status === 409));
  assert.equal(writes, 0);
  repo.resolveForAdmin = read;
  const { calls, result } = await withProviderResponses([response], () => connectXAccount({}, input));
  assert.match(calls[0].headers.get("authorization"), /oauth_consumer_key="consumer-key-123"/u);
  assert.match(calls[0].headers.get("authorization"), /oauth_token="new-token"/u);
  assert.equal(writes, 1);
  const [other, saved] = parseXAccounts(stored.values.accounts);
  assert.deepEqual(other, peer);
  assert.notEqual(saved.generation, owner.generation);
  assert.deepEqual(saved, { ...owner, ...input.credentials, username: "renamed", generation: saved.generation });
  assert.deepEqual(result.find(a => a.id === owner.id), { id: owner.id, username: "renamed", generation: saved.generation,
    ownerUserId: "alice", needsReconnect: false });
  await withProviderResponses([], () => assert.rejects(connectXAccount({}, input), err => err.status === 409));
});

test("Ads denials distinguish app, account and billing access without echoing arbitrary provider text", async () => {
  for (const [code, expected] of [
    ["UNAUTHORIZED_CLIENT_APPLICATION", /UNAUTHORIZED_CLIENT_APPLICATION.*Update keys/u],
    ["ACCOUNT_NOT_FOUND", /ACCOUNT_NOT_FOUND.*account ID/u],
    ["FUNDING_INSTRUMENT_ACCESS_NOT_ALLOWED", /FUNDING_INSTRUMENT_ACCESS_NOT_ALLOWED.*billing/u],
    [CREDS.apiKey, /Standard Ads API/u],
  ]) {
    await withProviderResponses([{ status: 403, body: { errors: [{ code, message: CREDS.accessToken }] } }],
      () => assert.rejects(xAdsProviderJson("/12/accounts", CREDS), err => {
        assert.equal(err.status, 403);
        assert.match(err.message, expected);
        assert.ok(!Object.values(CREDS).some(value => err.message.includes(value)));
        return true;
      }));
  }
});
