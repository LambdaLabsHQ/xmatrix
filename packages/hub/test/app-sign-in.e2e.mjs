import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { inTestTransaction, startPgHubWorker } from "./agent-launch-postgres.fixture.mjs";
import { createFileScopedHubWorker } from "./e2e-utils.mjs";

const base64url = (bytes) => Buffer.from(bytes).toString("base64url");

function pkce() {
  const verifier = base64url(randomBytes(32));
  return { verifier, challenge: base64url(createHash("sha256").update(verifier).digest()) };
}

/** The running worker's own database. */
const query = (sql, values = []) => inTestTransaction(tx => tx.query({ text: sql, values }));

/** A browser that has just come back from Google: it holds a session for `email`. */
async function signedInCookie(worker, email) {
  await query(`INSERT INTO control.auth_verifications(id,identifier,value,expires_at,created_at,updated_at)
    VALUES (gen_random_uuid()::text,$1,'135790:0',now()+interval '5 minutes',now(),now())`, [`sign-in-otp-${email}`]);
  const response = await worker.fetch("/api/auth/sign-in/email-otp", { method: "POST",
    headers: { "content-type": "application/json" }, body: JSON.stringify({ email, otp: "135790" }) });
  assert.equal(response.status, 200, await response.clone().text());
  return response.headers.getSetCookie().map(value => value.split(";", 1)[0]).filter(pair => !pair.endsWith("=")).join("; ");
}

/** A shared Hub whose Google and GitHub OAuth providers are configured. */
const sharedAppSignInWorker = createFileScopedHubWorker({}, () =>
  startPgHubWorker({ vars: {
    BETTER_AUTH_SECRET: "app-sign-in-fixture-secret-not-production",
    GOOGLE_CLIENT_ID: "google-fixture", GOOGLE_CLIENT_SECRET: "google-fixture",
    GITHUB_APP_CLIENT_ID: "github-fixture", GITHUB_APP_CLIENT_SECRET: "github-fixture",
  } }));

/** Starts a sign-in as the app's sheet would, and returns the flow the Hub will be called back on. */
async function start(worker, { provider = "google", redirectUri = "xmatrix://auth", challenge, state, cookie }) {
  const params = new URLSearchParams({ provider, redirect_uri: redirectUri, code_challenge: challenge,
    code_challenge_method: "S256", state });
  const response = await worker.fetch(`/api/auth/app/start?${params}`,
    { redirect: "manual", ...(cookie ? { headers: { cookie } } : {}) });
  if (response.status !== 302) return { response };
  const providerUrl = new URL(response.headers.get("location"));
  // The provider's state names Better Auth's stored record, which holds where it will call back.
  const [row] = await query("SELECT value FROM control.auth_verifications WHERE identifier=$1",
    [providerUrl.searchParams.get("state")]);
  const finish = new URL(JSON.parse(row.value).callbackURL);
  return { response, providerUrl, finish: `${finish.pathname}${finish.search}` };
}

describe("app sign-in", { concurrency: 5 }, () => {
test("a browser already signed in on the web finishes the app without a provider", async () => {
  const worker = await sharedAppSignInWorker.get();
  const email = `app-sign-in-${randomUUID()}@example.test`;
  const cookie = await signedInCookie(worker, email);
  await query("UPDATE control.auth_users SET created_at = now() - interval '2 days' WHERE email = $1", [email]);
  const { verifier, challenge } = pkce();
  const state = base64url(randomBytes(16));
  const params = new URLSearchParams({
    session_only: "1", redirect_uri: "xmatrix://auth",
    code_challenge: challenge, code_challenge_method: "S256", state,
  });
  // One start declares one intent: a provider and the browser session together are refused.
  const both = new URLSearchParams(params);
  both.set("provider", "google");
  assert.equal((await worker.fetch(`/api/auth/app/start?${both}`, { headers: { cookie }, redirect: "manual" })).status, 400);
  const response = await worker.fetch(`/api/auth/app/start?${params}`, { headers: { cookie }, redirect: "manual" });
  assert.equal(response.status, 302);
  const callback = new URL(response.headers.get("location"));
  assert.equal(`${callback.protocol}//${callback.host}`, "xmatrix://auth");
  assert.equal(callback.searchParams.get("state"), state);
  assert.equal(callback.searchParams.get("new_account"), null);
  const code = callback.searchParams.get("code");
  assert.match(code, /^[a-f0-9]{64}$/u);

  const issued = await worker.fetch("/api/auth/app/token", { method: "POST",
    headers: { "content-type": "application/json" }, body: JSON.stringify({ code, codeVerifier: verifier }) });
  assert.equal(issued.status, 200);
  assert.equal((await issued.json()).user.email, email);
});

test("choosing a provider opens it even when the browser is signed in, so another account can be picked", async () => {
  const worker = await sharedAppSignInWorker.get();
  const cookie = await signedInCookie(worker, `app-sign-in-${randomUUID()}@example.test`);
  const started = await start(worker, { challenge: pkce().challenge, state: base64url(randomBytes(16)), cookie });
  assert.equal(started.response.status, 302);
  assert.equal(started.providerUrl.origin, "https://accounts.google.com");
  assert.equal(started.providerUrl.searchParams.get("prompt"), "select_account");
});

test("an app that only checks the browser session stays on its buttons when there is none", async () => {
  const worker = await sharedAppSignInWorker.get();
  const state = base64url(randomBytes(16));
  const params = new URLSearchParams({
    session_only: "1", redirect_uri: "xmatrix://auth",
    code_challenge: pkce().challenge, code_challenge_method: "S256", state,
  });
  const response = await worker.fetch(`/api/auth/app/start?${params}`, { redirect: "manual" });
  assert.equal(response.status, 302);
  const callback = new URL(response.headers.get("location"));
  assert.equal(`${callback.protocol}//${callback.host}`, "xmatrix://auth");
  assert.equal(callback.searchParams.get("error"), "sign_in_required");
  assert.equal(callback.searchParams.get("state"), state);
  assert.equal(callback.searchParams.get("code"), null);
});

test("an app signs in at a provider and redeems its code once, with its own verifier only", async () => {
  const worker = await sharedAppSignInWorker.get();
  const email = `app-sign-in-${randomUUID()}@example.test`;
  const { verifier, challenge } = pkce();
  const state = base64url(randomBytes(16));
  const started = await start(worker, { challenge, state });
  assert.equal(started.response.status, 302);
  assert.equal(started.providerUrl.origin, "https://accounts.google.com");
  assert.equal(started.providerUrl.searchParams.get("prompt"), "select_account");
  assert.ok(started.response.headers.getSetCookie().length > 0, "the browser keeps the provider state binding");

  const cookie = await signedInCookie(worker, email);
  const finished = await worker.fetch(started.finish, { headers: { cookie }, redirect: "manual" });
  assert.equal(finished.status, 302);
  const callback = new URL(finished.headers.get("location"));
  assert.equal(`${callback.protocol}//${callback.host}`, "xmatrix://auth");
  assert.equal(callback.searchParams.get("state"), state);
  // The provider sign-in made this account just now, and the app is told so.
  assert.equal(callback.searchParams.get("new_account"), "1");
  const code = callback.searchParams.get("code");
  assert.match(code, /^[a-f0-9]{64}$/u);

  // The provider's answer is handed over once.
  assert.equal((await worker.fetch(started.finish, { headers: { cookie }, redirect: "manual" })).status, 410);

  const redeem = (codeVerifier) => worker.fetch("/api/auth/app/token", { method: "POST",
    headers: { "content-type": "application/json" }, body: JSON.stringify({ code, codeVerifier }) });
  // Whoever intercepted the callback lacks the verifier.
  assert.equal((await redeem(pkce().verifier)).status, 400);
  const issued = await redeem(verifier);
  assert.equal(issued.status, 200);
  const session = await issued.json();
  assert.equal(session.user.email, email);
  assert.ok(session.token && session.refreshToken && session.hubUrl && session.relayUrl);
  // A lost response is answered again with the same session, not a second one.
  assert.equal((await (await redeem(verifier)).json()).refreshToken, session.refreshToken);
});

test("an app's sign-in refused at the provider, or with a foreign callback, gives the app no code", async () => {
  const worker = await sharedAppSignInWorker.get();
  const { challenge } = pkce();
  const foreign = await start(worker, { provider: "github", redirectUri: "https://evil.example/callback",
    challenge, state: base64url(randomBytes(16)) });
  assert.equal(foreign.response.status, 400);

  const state = base64url(randomBytes(16));
  const started = await start(worker, { provider: "github", redirectUri: "http://127.0.0.1:53682/callback",
    challenge, state });
  assert.equal(started.response.status, 302);
  assert.equal(started.providerUrl.origin, "https://github.com");
  const refused = await worker.fetch(`${started.finish}&failed=1&error=access_denied`, { redirect: "manual" });
  assert.equal(refused.status, 302);
  assert.equal(refused.headers.get("location"),
    `http://127.0.0.1:53682/callback?error=access_denied&state=${state}`);
});

test("Chrome extension silently exchanges a web session cookie and refuses non-extension origins", async () => {
  const worker = await sharedAppSignInWorker.get();
  const extOrigin = "chrome-extension://kaickfjmldmlelnfijaahialjpnebnak";
  const extHeaders = {
    origin: extOrigin,
    "content-type": "application/json",
    "x-xmatrix-client-platform": "chrome-extension",
  };

  // Non-extension origins or missing platform header are refused (CSRF lock).
  assert.equal((await worker.fetch("/api/auth/extension/session", {
    method: "POST",
    headers: { origin: "https://evil.example", "content-type": "application/json", "x-xmatrix-client-platform": "chrome-extension" },
    body: JSON.stringify({ silent: true }),
  })).status, 403);
  assert.equal((await worker.fetch("/api/auth/extension/session", {
    method: "POST",
    headers: { origin: extOrigin, "content-type": "application/json" },
    body: JSON.stringify({ silent: true }),
  })).status, 403);

  // Without a web cookie, Hub reports signedIn: false and provides its canonical Web /login URL.
  const unsigned = await worker.fetch("/api/auth/extension/session", {
    method: "POST",
    headers: extHeaders,
    body: JSON.stringify({ silent: true }),
  });
  assert.equal(unsigned.status, 200);
  assert.equal(unsigned.headers.get("access-control-allow-origin"), extOrigin);
  assert.equal(unsigned.headers.get("access-control-allow-credentials"), "true");
  const unsignedJson = await unsigned.json();
  assert.equal(unsignedJson.signedIn, false);
  assert.ok(unsignedJson.loginUrl.endsWith("/login"));

  // With a web session cookie, silent: false still skips minting (used after explicit sign-out).
  const email = `ext-cookie-${randomUUID()}@example.test`;
  const cookie = await signedInCookie(worker, email);
  const skipped = await worker.fetch("/api/auth/extension/session", {
    method: "POST",
    headers: { ...extHeaders, cookie },
    body: JSON.stringify({ silent: false }),
  });
  assert.equal(skipped.status, 200);
  assert.equal((await skipped.json()).signedIn, false);

  // With a web session cookie and silent: true, Hub mints an extension session labeled "xMatrix Chrome extension".
  const signed = await worker.fetch("/api/auth/extension/session", {
    method: "POST",
    headers: { ...extHeaders, cookie },
    body: JSON.stringify({ silent: true }),
  });
  assert.equal(signed.status, 200);
  const signedJson = await signed.json();
  assert.equal(signedJson.signedIn, true);
  assert.equal(signedJson.user.email, email);
  assert.ok(signedJson.token && signedJson.refreshToken && signedJson.hubUrl && signedJson.relayUrl);

  const sessions = await worker.fetch("/api/me/sessions", {
    headers: { authorization: `Bearer ${signedJson.token}` },
  });
  assert.equal(sessions.status, 200);
  const listed = (await sessions.json()).sessions;
  assert.ok(listed.some((row) => row.current && row.userAgent === "xMatrix Chrome extension"));
});

test("Web /login authorizes a one-time PKCE code for the Chrome extension redeemed at /api/auth/app/token", async () => {
  const worker = await sharedAppSignInWorker.get();
  const email = `ext-pkce-${randomUUID()}@example.test`;
  const cookie = await signedInCookie(worker, email);
  const { verifier, challenge } = pkce();
  const state = base64url(randomBytes(16));

  // Get a human Bearer token via the existing web session.
  const tokenResp = await worker.fetch("/api/auth/token", { headers: { cookie } });
  assert.equal(tokenResp.status, 200);
  const { token: bearer } = await tokenResp.json();

  // Unauthenticated or invalid PKCE requests are refused.
  assert.equal((await worker.fetch("/api/auth/extension/authorize", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ codeChallenge: challenge, codeChallengeMethod: "S256", state }),
  })).status, 401);
  assert.equal((await worker.fetch("/api/auth/extension/authorize", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    body: JSON.stringify({ codeChallenge: "short", codeChallengeMethod: "S256", state }),
  })).status, 400);

  // Valid request mints a one-time code bound to challenge + state.
  const authResp = await worker.fetch("/api/auth/extension/authorize", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    body: JSON.stringify({ codeChallenge: challenge, codeChallengeMethod: "S256", state }),
  });
  assert.equal(authResp.status, 200);
  const { code, state: returnedState } = await authResp.json();
  assert.equal(returnedState, state);
  assert.match(code, /^[a-f0-9]{64}$/u);

  // Wrong verifier is rejected; matching verifier yields a session labeled "xMatrix Chrome extension".
  assert.equal((await worker.fetch("/api/auth/app/token", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code, codeVerifier: pkce().verifier }),
  })).status, 400);

  const redeemed = await worker.fetch("/api/auth/app/token", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code, codeVerifier: verifier }),
  });
  assert.equal(redeemed.status, 200);
  const extSession = await redeemed.json();
  assert.equal(extSession.user.email, email);
  assert.ok(extSession.token && extSession.refreshToken);

  const sessions = await worker.fetch("/api/me/sessions", {
    headers: { authorization: `Bearer ${extSession.token}` },
  });
  assert.equal(sessions.status, 200);
  assert.ok((await sessions.json()).sessions.some((row) => row.current && row.userAgent === "xMatrix Chrome extension"));
});
});
