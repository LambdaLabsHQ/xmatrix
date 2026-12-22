import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { APP_CONNECTOR_PROVIDER_MANIFESTS } from "../../protocol/src/app-connector-manifests.ts";
import { PAGERDUTY_ACTIONS, verifyPagerDuty } from "../src/connectors/actions/pagerduty.ts";
import { actionRefusal } from "../src/connectors/connector-commands.ts";
import { exchangeOAuthGrant, oauthAuthorizeUrl, oauthClient, refreshOAuthFields, verifyOAuthState } from "../src/connectors/oauth.ts";
import { verifyOAuthStateClaims } from "../src/connectors/oauth-state.ts";
import { pagerDutyGrantContext, validatePagerDutyGrant } from "../src/connectors/pagerduty-oauth.ts";
import { assertSavedRotation, runRefreshedAction } from "./support/connection-credentials-fixture.mjs";
import { assertNoSecretLeak } from "./support/connector-contract.mjs";
import { stubFetchResponses } from "./support/fetch-responses.mjs";

const settings = { CONNECTOR_PAGERDUTY_CLIENT_ID: "pd-fixture-client", CONNECTOR_PAGERDUTY_CLIENT_SECRET: "pd-fixture-secret" };
const client = oauthClient(settings, "pagerduty");
const callback = "https://hub.example/api/connectors/oauth/callback";
const issuer = "https://app.pagerduty.com/global/oauth/anonymous";
const publicKeys = "https://identity.pagerduty.com/global/oauth/anonymous/jwks";
const scopes = "abilities.read incidents.read incidents.write openid";
const grant = { access_token: "pd-fixture-access", refresh_token: "pd-fixture-refresh", token_type: "Bearer", expires_in: 86_400, scope: scopes };
const account = { oauthClientId: client.clientId, oauthRegion: "eu", oauthAccountId: "Q1ACCOUNT", oauthSubdomain: "made-by-robot" };
const saved = { ...account, oauthToken: grant.access_token, oauthRefreshToken: grant.refresh_token, oauthScopes: scopes, oauthExpiresAt: String(Date.now() + 3_600_000), apiRegion: "us", fromEmail: "untrusted-manual@example.com" };
const { privateKey, publicKey } = await generateKeyPair("RS256");
const jwk = { ...await exportJWK(publicKey), kid: "pd-fixture-kid", use: "sig", alg: "RS256" };
const exchangeOAuthCode = async (...args) => (await exchangeOAuthGrant(...args)).fields;

async function signedGrant(changes = {}, tokenChanges = {}) {
  const { iss = issuer, exp = "1h", ...overrides } = changes;
  const claims = {
    aud: ["https://api.eu.pagerduty.com", client.clientId], azp: client.clientId, purpose: "id",
    at_hash: createHash("sha256").update(grant.access_token).digest().subarray(0, 16).toString("base64url"),
    account_id: account.oauthAccountId, subdomain: account.oauthSubdomain,
    sub: "private-subject@example.com", user_id: "PRIVATE_USER_ID", region: "provider-region-label", ...overrides,
  };
  const id_token = await new SignJWT(claims).setProtectedHeader({ alg: "RS256", kid: jwk.kid, jku: "https://attacker.example/untrusted-jwks" })
    .setIssuer(iss).setIssuedAt().setExpirationTime(exp).sign(privateKey);
  return { ...grant, id_token, ...tokenChanges };
}

async function withProvider(responses, operation) {
  const stub = stubFetchResponses(responses);
  try { return { value: await operation(), calls: stub.calls }; } finally { stub.restore(); }
}
const authorize = now => oauthAuthorizeUrl(client, { spaceId: "pd-space", userId: "pd-admin", redirectUri: callback, now }).then(u => new URL(u));

test("PagerDuty PKCE OAuth, ID-token signature/region/account verification, and refusal boundaries", async () => {
  const [first, second] = [await authorize(), await authorize()];
  assert.deepEqual([first.origin, first.searchParams.get("scope"), first.searchParams.get("code_challenge_method")],
    ["https://identity.pagerduty.com", "abilities.read incidents.read incidents.write", "S256"]);
  assert.notEqual(first.searchParams.get("code_challenge"), second.searchParams.get("code_challenge"));
  const state = first.searchParams.get("state");
  assertNoSecretLeak(state, [/verifier/, /pd-fixture-secret/]);
  const claims = await verifyOAuthStateClaims(state, client.clientSecret);
  assert.deepEqual([claims.clientId, claims.redirectUri], [client.clientId, callback]);
  const proof = await verifyOAuthState(settings, state);
  assert.deepEqual([proof.spaceId, proof.userId], ["pd-space", "pd-admin"]);

  const { value, calls } = await withProvider([{ body: await signedGrant() }, { body: { keys: [jwk] } }],
    () => exchangeOAuthCode(client, "one-use-code", callback, state));
  const form = Object.fromEntries(calls[0].body);
  assert.equal(createHash("sha256").update(form.code_verifier).digest("base64url"), first.searchParams.get("code_challenge"));
  assert.equal(calls[1].url, publicKeys);
  assert.deepEqual(Object.fromEntries(Object.entries(value).filter(([k]) => k in account)), account);
  assert.equal(value.oauthScopes, scopes);
  assertNoSecretLeak(value, [/PRIVATE_USER_ID/, /private-subject/, /id_token/, /verifier/, /pd-fixture-secret/]);

  // Invalid PKCE/state never hits token exchange
  const expired = (await authorize(Date.now() - 11 * 60_000)).searchParams.get("state");
  const idle = stubFetchResponses([]);
  try {
    for (const bad of [undefined, "bad", `${state}x`, expired]) await assert.rejects(exchangeOAuthCode(client, "code", callback, bad), /proof/);
    await assert.rejects(exchangeOAuthCode(client, "code", "https://other.example/cb", state), /proof/);
    assert.equal(await verifyOAuthState({ ...settings, CONNECTOR_PAGERDUTY_CLIENT_ID: "changed-client" }, state), undefined);
    await assert.rejects(exchangeOAuthCode({ ...client, clientId: "changed-client" }, "code", callback, state), /proof/);
    await assert.rejects(exchangeOAuthCode({ ...client, clientSecret: "changed-secret" }, "code", callback, state), /proof/);
    assert.equal(idle.calls.length, 0);
  } finally { idle.restore(); }

  // Grant validation & signed region/claims checks
  validatePagerDutyGrant(grant);
  for (const ch of [{ scope: "openid" }, { scope: "read write" }, { scope: "abilities.read incidents.read" }, { scope: `${scopes} users.read` },
    { scope: `${scopes} incidents.read` }, { token_type: "Basic" }, { refresh_token: "" }, { access_token: "token\nheader" },
    { expires_in: true }, { expires_in: [3600] }, { expires_in: 0 }, { expires_in: 86_401 }, { expires_in: 1.5 }]) {
    assert.throws(() => validatePagerDutyGrant({ ...grant, ...ch }), /scoped, rotating/);
  }
  for (const [api, region] of [["https://api.pagerduty.com", "us"], ["https://api.eu.pagerduty.com", "eu"]]) {
    const run = await withProvider([{ body: { keys: [jwk] } }], async () => pagerDutyGrantContext(client.clientId, await signedGrant({ aud: [api, client.clientId], region: "untrusted" })));
    assert.equal(run.value.oauthRegion, region);
  }
  const badGrants = await Promise.all([
    { aud: ["https://attacker.example", client.clientId] }, { aud: ["https://api.pagerduty.com", "other-client"] },
    { aud: ["https://api.pagerduty.com", "https://api.eu.pagerduty.com", client.clientId] }, { azp: "other" },
    { purpose: "access" }, { at_hash: "wrong" }, { account_id: "../account" }, { subdomain: "../other" },
    { iss: "https://identity.pagerduty.com/global/oauth/anonymous" }, { exp: 1 },
  ].map(c => signedGrant(c)));
  const altered = await signedGrant();
  altered.id_token = `${altered.id_token.slice(0, -5)}aaaaa`;
  badGrants.push(await signedGrant({}, { access_token: "other" }), { ...grant, id_token: "forged.payload.sig" }, { ...grant }, altered);
  for (const payload of badGrants) await assert.rejects(withProvider([{ body: { keys: [jwk] } }], () => pagerDutyGrantContext(client.clientId, payload)), /scoped, rotating/);
  await assert.rejects(withProvider([{ body: { keys: [jwk] } }], async () => pagerDutyGrantContext(client.clientId, await signedGrant({ account_id: "Q2OTHER" }), saved)), /scoped, rotating/);

  // Refresh key verification & secret redaction
  const tok = await signedGrant();
  for (const keys of [[], [{ ...jwk, kid: "unrelated" }], null]) {
    await assert.rejects(withProvider([{ body: tok }, { body: { keys } }], () => exchangeOAuthCode(client, "code", callback, state)));
  }
  for (const ch of [{ aud: ["https://api.pagerduty.com", client.clientId] }, { subdomain: "other-account" }]) {
    await assert.rejects(withProvider([{ body: await signedGrant(ch) }, { body: { keys: [jwk] } }],
      () => refreshOAuthFields(settings, "pagerduty", { ...saved, oauthExpiresAt: "1" })), /scoped, rotating/);
  }
  const refreshed = await withProvider([{ body: tok }, { body: { keys: [jwk] } }], () => refreshOAuthFields(settings, "pagerduty", { ...saved, oauthExpiresAt: "1" }));
  assert.deepEqual([refreshed.value.oauthAccountId, refreshed.calls.map(c => c.url)], [account.oauthAccountId, ["https://identity.pagerduty.com/oauth/token", publicKeys]]);
  await assert.rejects(withProvider([{ status: 401, body: { error_description: "PRIVATE_PROVIDER_TOKEN" } }],
    () => exchangeOAuthCode(client, "code", callback, state)), e => !e.message.includes("PRIVATE_PROVIDER_TOKEN"));
});

test("PagerDuty rotation CAS, regional Bearer vs manual From, and read_incident context bounds", async () => {
  const refreshing = ({ credentials = { ...saved, oauthExpiresAt: "1" }, response = { ...grant, access_token: "rotated-access", refresh_token: "rotated-refresh" }, conflict = false, status = 200, env = settings } = {}) =>
    runRefreshedAction({ env, providerId: "pagerduty", credentials, response, conflict, status, action: current => PAGERDUTY_ACTIONS.resolve.execute({ credentials: current }, { incident: "Q1INCIDENT" }) });

  const run = await refreshing();
  assertSavedRotation(run, "rotated-access", "rotated-refresh");
  assert.deepEqual([run.calls.map(c => c.method), run.calls[1].headers.get("authorization")], [["POST", "PUT"], "Bearer rotated-access"]);
  for (const opts of [{ conflict: true }, { status: 401 }]) {
    const rej = await refreshing(opts);
    assert.ok(rej.error && rej.calls.length === (opts.conflict ? 1 : 2));
  }
  for (const opts of [{ env: {} }, { env: { ...settings, CONNECTOR_PAGERDUTY_CLIENT_ID: "new" } }, { credentials: { ...saved, oauthRefreshToken: "" } },
    { credentials: { ...saved, oauthExpiresAt: "NaN" } }, { credentials: { ...saved, oauthRegion: "unknown" } },
    { credentials: { ...saved, oauthAccountId: "" } }, { credentials: { ...saved, oauthScopes: "openid" } }]) {
    const r = await refreshing(opts);
    assert.ok(r.error && r.calls.length === 0 && r.puts.length === 0);
  }
  for (const response of [{ ...grant, refresh_token: "" }, { ...grant, scope: "openid" }]) {
    const r = await refreshing({ response });
    assert.ok(r.error && r.calls.length === 1 && r.puts.length === 0);
  }
  assert.equal((await withProvider([], () => refreshOAuthFields(settings, "pagerduty", saved))).value, undefined);

  // OAuth regional Bearer vs manual From & verifyPagerDuty
  const read = PAGERDUTY_ACTIONS.read_incident;
  const manifest = APP_CONNECTOR_PROVIDER_MANIFESTS.find(p => p.id === "pagerduty");
  assert.deepEqual([manifest.actions.find(a => a.id === "read_incident").effect, read.requires, PAGERDUTY_ACTIONS.note.requires], ["read", ["apiKey|oauthToken"], ["apiKey|oauthToken"]]);
  assert.equal(actionRefusal({ providerId: "pagerduty", actionId: "read_incident", effect: "read", mode: null, senderKind: "agent" }), undefined);
  assert.match(actionRefusal({ providerId: "pagerduty", actionId: "read_incident", effect: "read", mode: "deny", senderKind: "agent" }), /denied/);
  assert.equal(actionRefusal({ providerId: "pagerduty", actionId: "resolve", effect: "write", mode: null, senderKind: "agent" }), undefined);

  const euInc = { id: "Q1INCIDENT", type: "incident", title: "E2E task", status: "triggered", html_url: "https://made-by-robot.eu.pagerduty.com/incidents/Q1INCIDENT" };
  const oauthRun = await withProvider([{ body: { abilities: [] } }, { body: { incident: euInc } }, { body: { notes: [] } }, { body: {} }], async () => {
    await verifyPagerDuty(saved);
    await read.execute({ credentials: saved }, { incident: "Q1INCIDENT" });
    await PAGERDUTY_ACTIONS.note.execute({ credentials: saved }, { incident: "Q1INCIDENT", text: "test" });
  });
  assert.ok(oauthRun.calls.every(c => c.url.startsWith("https://api.eu.pagerduty.com/") && c.headers.get("authorization") === `Bearer ${saved.oauthToken}` && c.headers.get("from") === null));
  await assert.rejects(withProvider([], () => PAGERDUTY_ACTIONS.resolve.execute({ credentials: { apiKey: "manual" } }, { incident: "Q1INCIDENT" })), /acting email/);
  const manual = await withProvider([{ body: {} }], () => PAGERDUTY_ACTIONS.resolve.execute({ credentials: { apiKey: "manual", fromEmail: "actor@example.com", apiRegion: "eu" } }, { incident: "Q1INCIDENT" }));
  assert.equal(manual.calls[0].headers.get("from"), "actor@example.com");
  await assert.rejects(verifyPagerDuty({}), /needs OAuth/);
  await verifyPagerDuty({ webhookSecret: "signed-hook-only" });
  await assert.rejects(withProvider([], () => verifyPagerDuty({ apiKey: "manual", apiRegion: "https://attacker.example" })), /us or eu/);
  await assert.rejects(withProvider([{ body: { incident: { ...euInc, html_url: "https://other.eu.pagerduty.com/incidents/Q1INCIDENT" } } }], () => read.execute({ credentials: saved }, { incident: "Q1INCIDENT" })), /incident link/);

  // read_incident target validation, fencing, truncation, malformed/oversized refusal
  for (const target of ["123", "", "../Q1ABC2DEF", "https://attacker.example/Q1ABC2DEF", "q".repeat(33), "ß"]) assert.equal(typeof read.parse({ target, text: "" }), "string");
  assert.equal(typeof read.parse({ target: "Q1ABC2DEF", text: "extra" }), "string");

  const incident = {
    id: "Q1ABC2DEF", type: "incident", title: "Database unavailable", status: "triggered", urgency: "high",
    html_url: "https://example.pagerduty.com/incidents/Q1ABC2DEF?tracking=1#details",
    assignments: [{ assignee: { summary: "profile-private-name", email: "profile-private-email" } }],
    body: { details: { password: "private-arbitrary-details" } },
  };
  const execRead = (responses, credentials = { apiKey: "scoped-test-key" }) =>
    withProvider(responses, () => read.execute({ credentials }, read.parse({ target: "q1abc2def", text: "" })));

  const ctxRun = await execRead([{ body: { incident } }, { body: { notes: [{ content: "Investigate https://attacker.example\n```\n~~~", user: { summary: "private-note-author" } }] } }], { apiKey: "scoped-test-key", fromEmail: "private-from-email" });
  assert.deepEqual(ctxRun.calls.map(c => c.url), ["https://api.pagerduty.com/incidents/Q1ABC2DEF", "https://api.pagerduty.com/incidents/Q1ABC2DEF/notes"]);
  assert.match(ctxRun.value.summary, /untrusted:\n````\n[\s\S]*Database unavailable[\s\S]*Status: triggered[\s\S]*Urgency: high/);
  assertNoSecretLeak(ctxRun.value.summary, [/private/, /scoped-test-key/]);
  assert.equal(ctxRun.value.url, "https://example.pagerduty.com/incidents/Q1ABC2DEF");

  const bounded = await execRead([{ body: { incident } }, { body: { notes: Array.from({ length: 21 }, (_, i) => ({ content: i === 20 ? "last-note-omitted" : "z".repeat(700) })) } }]);
  assert.match(bounded.value.summary, /additional notes omitted; truncated at 12,000/);
  assert.ok(bounded.value.summary.length < 12_300 && !bounded.value.summary.includes("last-note-omitted"));

  for (const ch of [{ id: "Q2OTHER" }, { type: "user" }, { title: null }, { status: "invented" }, { urgency: 1 },
    { html_url: "https://attacker.example/incidents/Q1ABC2DEF" }, { html_url: "http://example.pagerduty.com/incidents/Q1ABC2DEF" },
    { html_url: "https://user:pass@example.pagerduty.com/incidents/Q1ABC2DEF" }, { html_url: "https://example.pagerduty.com/incidents/Q2OTHER" }]) {
    await assert.rejects(execRead([{ body: { incident: { ...incident, ...ch } } }]));
  }
  for (const notes of [null, {}, [{ content: 1 }], [null], Array.from({ length: 1_001 }, () => ({ content: "x" }))]) {
    await assert.rejects(execRead([{ body: { incident } }, { body: { notes } }]), /notes/);
  }
  for (const status of [401, 403, 404, 429, 503]) await assert.rejects(execRead([{ body: {}, status }]), /Provider returned/);
  await assert.rejects(execRead([{ body: { incident } }, { body: { notes: [{ content: "x".repeat(256 * 1024) }] } }]), /response is too large/);
});
