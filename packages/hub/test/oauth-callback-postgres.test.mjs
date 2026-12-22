import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { describe } from "node:test";
import { createAuthorityDatabase, PostgresAccountDeletionRepository } from "../../db/dist/index.js";
import { integration, isolatedPostgres } from "../../db/test/postgres-database.fixture.mjs";
import { reportError, sendErrorReports } from "@xmatrix/protocol/error-reporting";
import { logBetterAuthHandlerMetrics } from "../src/auth-observability.ts";
import { createAuth, verifyBetterAuthEmailOtp } from "../src/better-auth.ts";
import { sentryEventMetadata } from "../src/connectors/actions/sentry-event-metadata.ts";
import { captureErrorReports, exceptionEvents } from "./support/error-reports.mjs";

const cookiesOf = (res) => res.headers.getSetCookie().map((v) => v.split(";", 1)[0]).filter((p) => !p.endsWith("=")).join("; ");

async function authPgFixture(prefix, host = "oauth.test") {
  const f = await isolatedPostgres(prefix, { shard: true });
  const env = {
    AUTH_AUTHORITY: "postgres",
    RELAY_POSTGRES: { connectionString: f.url.toString() },
    RELAY_POSTGRES_SHARD_ID: "shard-0",
    BETTER_AUTH_SECRET: `isolated-${prefix}-fixture-secret-not-production`,
    GOOGLE_CLIENT_ID: "fixture",
    GOOGLE_CLIENT_SECRET: "fixture",
    GITHUB_APP_CLIENT_ID: "github-fixture",
    GITHUB_APP_CLIENT_SECRET: "github-fixture",
    APP_URL: `https://app.${host}`,
    HUB_URL: `https://hub.${host}`,
  };
  const auth = createAuth(env);
  const ip = `2001:db8:${f.suffix.slice(0, 4)}:${f.suffix.slice(4, 8)}::1`;
  const call = (path, { body, cookie, method } = {}) => auth.handler(new Request(`${env.HUB_URL}/api/auth${path}`, {
    method: method ?? (body ? "POST" : "GET"),
    headers: { origin: env.APP_URL, "cf-connecting-ip": ip, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }));
  return { ...f, env, auth, call };
}

async function metrics(t, path, response) {
  const log = t.mock.method(console, "log", () => {});
  try {
    await logBetterAuthHandlerMetrics(path, response);
    return log.mock.calls.map(({ arguments: args }) => JSON.parse(args[0]));
  } finally { log.mock.restore(); }
}

function totp(uri) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of new URL(uri).searchParams.get("secret").replace(/=+$/u, "")) bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(Number.parseInt(bits.slice(i, i + 8), 2));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", Buffer.from(bytes)).update(counter).digest();
  const off = digest[digest.length - 1] & 0xf;
  return String((digest.readUInt32BE(off) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

describe("auth oauth/2fa/passkey/password postgres", () => {
  for (const provider of ["google", "github"]) {
    integration(`${provider}: OAuth state validation, replay, 6-minute lifetime, and expiry`, async (t) => {
      const f = await authPgFixture(`oauth_${provider}`);
      try {
        t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
        const unknown = await f.call(`/callback/${provider}?state=unknown-state&code=private-code`);
        assert.equal(unknown.status, 302);
        assert.equal(unknown.headers.get("location"), `${f.env.APP_URL}/login?error=state_mismatch`);
        const logged = await metrics(t, `/api/auth/callback/${provider}`, unknown);
        assert.equal(logged[0].outcome, "error");
        assert.equal(JSON.stringify(logged).includes("private-code"), false);

        const start = (errUrl = `${f.env.APP_URL}/login`) => f.call("/sign-in/social", { body: { provider, callbackURL: `${f.env.APP_URL}/app`, errorCallbackURL: errUrl } });
        const s1 = await start(`${f.env.APP_URL}/login?from=fixture`);
        const st1 = new URL((await s1.json()).url).searchParams.get("state");
        const c1 = cookiesOf(s1);
        const denied1 = await f.call(`/callback/${provider}?state=${st1}&error=access_denied`, { cookie: c1 });
        assert.equal(denied1.headers.get("location"), `${f.env.APP_URL}/login?from=fixture&error=access_denied`);
        assert.equal((await f.call(`/callback/${provider}?state=${st1}&error=access_denied`, { cookie: c1 })).headers.get("location"), `${f.env.APP_URL}/login?error=state_mismatch`);

        const s2 = await start(), s3 = await start();
        const st2 = new URL((await s2.json()).url).searchParams.get("state");
        const st3 = new URL((await s3.json()).url).searchParams.get("state");
        const c3 = cookiesOf(s3);
        for (const cookie of [undefined, c3]) {
          assert.equal((await f.call(`/callback/${provider}?state=${st2}&error=access_denied`, { cookie })).headers.get("location"), `${f.env.APP_URL}/login?error=state_mismatch`);
        }
        t.mock.timers.tick(6 * 60_000);
        const c2 = s2.headers.getSetCookie().filter((v) => Number(/;\s*Max-Age=(\d+)/iu.exec(v)?.[1] ?? 0) > 360).map((v) => v.split(";", 1)[0]).join("; ");
        assert.equal((await f.call(`/callback/${provider}?state=${st2}&error=access_denied`, { cookie: c2 })).headers.get("location"), `${f.env.APP_URL}/login?error=access_denied`);
        t.mock.timers.tick((4 * 60 + 1) * 1_000);
        assert.equal((await f.call(`/callback/${provider}?state=${st3}&error=access_denied`, { cookie: c3 })).headers.get("location"), `${f.env.APP_URL}/login?error=state_mismatch`);
        assert.equal((await f.run("SELECT count(*)::int n FROM control.auth_sessions"))[0].n, 0);
      } finally { t.mock.timers.reset(); await f.close(); }
    });
  }

  integration("OAuth diagnostics (HUB-BR, HUB-G3) and Apple redirect refusals (HUB-G4, HUB-G5)", async (t) => {
    const f = await authPgFixture("oauth_diag");
    const envelopes = captureErrorReports(t);
    const warnings = t.mock.method(console, "warn", () => {});
    const errors = t.mock.method(console, "error", () => {});
    try {
      const flows = [];
      const secrets = ["private-callback-code"];
      for (const provider of ["google", "github"]) {
        const s = await f.call("/sign-in/social", { body: { provider, callbackURL: `${f.env.APP_URL}/app`, errorCallbackURL: `${f.env.APP_URL}/login` } });
        const o = await f.call("/sign-in/social", { body: { provider, callbackURL: `${f.env.APP_URL}/app`, errorCallbackURL: `${f.env.APP_URL}/login` } });
        const state = new URL((await s.json()).url).searchParams.get("state");
        const cookie = cookiesOf(s), otherCookie = cookiesOf(o);
        secrets.push(state, cookie.split("=", 2)[1], otherCookie.split("=", 2)[1]);
        flows.push({ provider, state, cookie, otherCookie });
      }
      for (const [kind, cookieFor] of [["missing", () => undefined], ["invalid", () => `${flows[0].cookie.split("=", 1)[0]}=private-invalid-sig`], ["different", (fl) => fl.otherCookie]]) {
        reportError(new Error("boundary"));
        await sendErrorReports();
        envelopes.splice(0);
        warnings.mock.resetCalls();
        await Promise.all(flows.map((fl) => f.call(`/callback/${fl.provider}?state=${fl.state}&code=private-callback-code`, { cookie: cookieFor(fl) })));
        await sendErrorReports();
        const events = exceptionEvents(envelopes.splice(0));
        assert.equal(events.length, 1);
        assert.deepEqual(sentryEventMetadata({ context: events[0].extra }), [`OAuth browser state: ${events[0].extra.oauth_provider} · cookie=${kind} · state=true · code=true · error=false`]);
        for (const sec of [...secrets, "private-invalid-sig"]) assert.equal(JSON.stringify(events[0]).includes(sec), false);
      }
      for (const fl of flows) assert.equal((await f.call(`/callback/${fl.provider}?state=${fl.state}&error=access_denied`, { cookie: fl.cookie })).headers.get("location"), `${f.env.APP_URL}/login?error=access_denied`);

      // HUB-G3: bare callbacks warn without Sentry report; stateless code reports once.
      for (const provider of ["google", "github"]) {
        assert.equal((await f.call(`/callback/${provider}`)).headers.get("location"), `${f.env.APP_URL}/login?error=state_not_found`);
      }
      await sendErrorReports();
      assert.equal(exceptionEvents(envelopes.splice(0)).length, 0);
      assert.equal((await f.call("/callback/google?code=private-stateless")).headers.get("location"), `${f.env.APP_URL}/login?error=state_not_found`);
      await sendErrorReports();
      const stateless = exceptionEvents(envelopes.splice(0));
      assert.equal(stateless.length, 1);
      assert.equal(JSON.stringify(stateless[0]).includes("private-stateless"), false);

      // HUB-G4/G5: Apple redirect & link refused cleanly; native idToken reaches verification.
      const appleStart = await f.call("/sign-in/social", { body: { provider: "apple", callbackURL: `${f.env.APP_URL}/app` } });
      assert.equal(appleStart.status, 400);
      assert.equal((await appleStart.json()).code, "APPLE_REDIRECT_NOT_SUPPORTED");
      assert.equal((await f.call("/link-social", { body: { provider: "apple" } })).status, 400);
      for (const method of ["GET", "POST"]) {
        assert.equal((await f.call("/callback/apple", { method })).headers.get("location"), `${f.env.APP_URL}/login?error=oauth_provider_not_found`);
      }
      assert.equal((await f.call("/sign-in/social", { body: { provider: "apple", idToken: { token: "bad", nonce: "n" } } })).status, 401);
      assert.equal(errors.mock.callCount(), 0);
    } finally { await f.close(); }
  });

  integration("GitHub private verified email account linking vs unverified refusal", async (t) => {
    const f = await authPgFixture("oauth_gh_link");
    let profile = { id: 1234, login: "gh-person", name: "GitHub Person", email: null }, email = "private@example.test", verified = true;
    const mock = t.mock.method(globalThis, "fetch", async (input) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url === "https://github.com/login/oauth/access_token") return Response.json({ access_token: "tok", token_type: "bearer", scope: "read:user user:email" });
      if (url === "https://api.github.com/user") return Response.json(profile);
      if (url === "https://api.github.com/user/emails") return Response.json([{ email, primary: true, verified }]);
      throw new Error(`Unexpected ${url}`);
    });
    const signIn = async () => {
      const s = await f.call("/sign-in/social", { body: { provider: "github", callbackURL: `${f.env.APP_URL}/app`, errorCallbackURL: `${f.env.APP_URL}/login` } });
      const state = new URL((await s.json()).url).searchParams.get("state");
      return f.call(`/callback/github?state=${state}&code=code`, { cookie: cookiesOf(s) });
    };
    try {
      assert.equal((await signIn()).headers.get("location"), `${f.env.APP_URL}/app`);
      const [{ id }] = await f.run("SELECT id FROM control.auth_users");
      email = "changed@example.test";
      assert.equal((await signIn()).headers.get("location"), `${f.env.APP_URL}/app`);
      assert.equal((await f.run("SELECT count(*)::int n FROM control.auth_users"))[0].n, 1);

      profile = { ...profile, id: 5678 };
      email = "private@example.test";
      verified = false;
      assert.ok(new URL((await signIn()).headers.get("location")).searchParams.has("error"));
      assert.equal((await f.run("SELECT count(*)::int n FROM control.auth_accounts"))[0].n, 1);
      verified = true;
      assert.equal((await signIn()).headers.get("location"), `${f.env.APP_URL}/app`);
      assert.deepEqual(await f.run("SELECT user_id FROM control.auth_accounts WHERE account_id='5678'"), [{ user_id: id }]);
    } finally { mock.mock.restore(); await f.close(); }
  });

  integration("two-factor TOTP/backup codes, Google photo preservation, passkeys, and password reset/deletion", async (t) => {
    const f = await authPgFixture("auth_2fa_pk_pw", "passkey.test");
    const EMAIL = "reviewer@example.test";
    const password = "isolated-test-password-46-characters-only";
    try {
      await f.run(`INSERT INTO control.auth_users(id,name,email,email_verified,created_at,updated_at,handle)
        VALUES ('reviewer','Reviewer',$1,true,now(),now(),'reviewer'),('unverified','U','unverified@example.test',false,now(),now(),'unverified')`, [EMAIL]);
      const issueOtp = async (otp = "246810") => {
        await f.run("DELETE FROM control.auth_verifications WHERE identifier=$1", [`sign-in-otp-${EMAIL}`]);
        await f.run("INSERT INTO control.auth_verifications(id,identifier,value,expires_at,created_at,updated_at) VALUES (gen_random_uuid()::text,$1,$2,now()+interval '5 minutes',now(),now())", [`sign-in-otp-${EMAIL}`, `${otp}:0`]);
        return otp;
      };
      const signInRes = await f.call("/sign-in/email-otp", { body: { email: EMAIL, otp: await issueOtp() } });
      const cookie = cookiesOf(signInRes);

      // Passkey registration options, list, delete.
      const reg = await (await f.call("/passkey/generate-register-options", { cookie })).json();
      assert.deepEqual([reg.rp.id, reg.rp.name], ["app.passkey.test", "xMatrix"]);
      await f.run(`INSERT INTO control.auth_passkeys(id,name,public_key,user_id,credential_id,counter,device_type,backed_up,transports,created_at) VALUES ('pk-1','Laptop','pub','reviewer','cred-1',0,'multiDevice',true,'internal',now())`);
      assert.equal((await (await f.call("/passkey/list-user-passkeys", { cookie })).json())[0].credentialID, "cred-1");
      assert.equal((await f.call("/passkey/delete-passkey", { cookie, body: { id: "pk-1" } })).status, 200);

      // 2FA enable -> verify -> login challenge -> backup code single-use -> OTP route refusal.
      const { totpURI, backupCodes } = await (await f.call("/two-factor/enable", { body: {}, cookie })).json();
      assert.equal(backupCodes.length, 10);
      assert.equal((await f.call("/two-factor/verify-totp", { body: { code: totp(totpURI) }, cookie })).status, 200);
      const firstFactor = await f.call("/sign-in/email-otp", { body: { email: EMAIL, otp: await issueOtp() } });
      assert.deepEqual(await firstFactor.json(), { twoFactorRedirect: true, twoFactorMethods: ["totp"] });
      assert.equal((await f.call("/two-factor/verify-totp", { body: { code: "000000" }, cookie: cookiesOf(firstFactor) })).status, 401);
      assert.equal((await f.call("/two-factor/verify-totp", { body: { code: totp(totpURI) }, cookie: cookiesOf(firstFactor) })).status, 200);

      const b1 = await f.call("/sign-in/email-otp", { body: { email: EMAIL, otp: await issueOtp() } });
      assert.equal((await f.call("/two-factor/verify-backup-code", { body: { code: backupCodes[0] }, cookie: cookiesOf(b1) })).status, 200);
      const b2 = await f.call("/sign-in/email-otp", { body: { email: EMAIL, otp: await issueOtp() } });
      assert.equal((await f.call("/two-factor/verify-backup-code", { body: { code: backupCodes[0] }, cookie: cookiesOf(b2) })).status, 401);

      await issueOtp("135790");
      await assert.rejects(verifyBetterAuthEmailOtp(f.env, EMAIL, "135790"), (e) => e.status === 403 && e.code === "two_factor_required");

      // Google callback respects initial photo, custom replacement, and 2FA redirect.
      const googleCb = async (email, picture) => {
        const s = await f.call("/sign-in/social", { body: { provider: "google", callbackURL: `${f.env.APP_URL}/app` } });
        const st = new URL((await s.json()).url).searchParams.get("state");
        const idToken = [{ alg: "none", typ: "JWT" }, { sub: `g-${email}`, email, picture, email_verified: true, name: "R", iss: "https://accounts.google.com", aud: "fixture", exp: Math.floor(Date.now() / 1000) + 600 }]
          .map((p) => Buffer.from(JSON.stringify(p)).toString("base64url")).join(".") + ".";
        const real = globalThis.fetch;
        const m = t.mock.method(globalThis, "fetch", async (inp, init) => String(inp instanceof Request ? inp.url : inp).startsWith("https://oauth2.googleapis.com/token")
          ? Response.json({ access_token: "a", id_token: idToken, token_type: "Bearer", expires_in: 3600 }) : real(inp, init));
        try { return await f.call(`/callback/google?state=${st}&code=c`, { cookie: cookiesOf(s) }); } finally { m.mock.restore(); }
      };
      assert.equal((await googleCb(EMAIL)).headers.get("location"), `${f.env.APP_URL}/login?two_factor=1&next=%2Fapp`);
      await googleCb("new-user@example.test", "https://lh3.googleusercontent.com/initial");
      assert.equal((await f.run("SELECT image FROM control.auth_users WHERE email='new-user@example.test'"))[0].image, "https://lh3.googleusercontent.com/initial");
      await f.run("UPDATE control.auth_users SET image=NULL WHERE email='new-user@example.test'");
      await googleCb("new-user@example.test", "https://lh3.googleusercontent.com/initial");
      assert.equal((await f.run("SELECT image FROM control.auth_users WHERE email='new-user@example.test'"))[0].image, null);

      // Password sign-up disabled, foreign callback rejected, reset single-use, unverified rejected, deletion clears credentials.
      await f.run("UPDATE control.auth_users SET two_factor_enabled=false WHERE id='reviewer'");
      assert.equal((await f.call("/sign-up/email", { body: { name: "No", email: "new@example.test", password } })).ok, false);
      assert.equal((await f.call("/request-password-reset", { body: { email: EMAIL, redirectTo: "https://evil.example/reset" } })).ok, false);
      await assert.rejects(f.call("/request-password-reset", { body: { email: EMAIL, redirectTo: `${f.env.APP_URL}/reset-password` } }));
      const [{ identifier }] = await f.run("SELECT identifier FROM control.auth_verifications WHERE value='reviewer' AND identifier LIKE 'reset-password:%'");
      const tok = identifier.slice("reset-password:".length);
      assert.equal((await f.call("/reset-password", { body: { token: tok, newPassword: "short" } })).ok, false);
      assert.equal((await f.call("/reset-password", { body: { token: tok, newPassword: password } })).ok, true);
      assert.equal((await f.call("/reset-password", { body: { token: tok, newPassword: password } })).ok, false);
      const login = await f.call("/sign-in/email", { body: { email: EMAIL, password } });
      assert.equal(login.ok, true);
      const sessionToken = (await login.json()).token;
      const [{ id: sessionId }] = await f.run("SELECT id FROM control.auth_sessions WHERE token=$1", [sessionToken]);
      const db = createAuthorityDatabase({ connectionString: f.url.toString(), shardId: "shard-0" });
      const deletion = new PostgresAccountDeletionRepository(db, [db], ["shard-0"]);
      await deletion.begin({ userId: "reviewer", sessionId, email: EMAIL, requestId: randomUUID(), receiptHash: "a".repeat(64) });
      await deletion.advance("reviewer", async () => true);
      assert.equal(await deletion.revoked("reviewer"), true);
      assert.equal((await f.call("/sign-in/email", { body: { email: EMAIL, password } })).ok, false);

      // Unverified email cannot sign in with password even after reset.
      await assert.rejects(f.call("/request-password-reset", { body: { email: "unverified@example.test", redirectTo: `${f.env.APP_URL}/reset-password` } }));
      const [{ identifier: uId }] = await f.run("SELECT identifier FROM control.auth_verifications WHERE value='unverified' AND identifier LIKE 'reset-password:%'");
      assert.equal((await f.call("/reset-password", { body: { token: uId.slice("reset-password:".length), newPassword: password } })).ok, true);
      assert.equal((await f.call("/sign-in/email", { body: { email: "unverified@example.test", password } })).ok, false);
    } finally { await f.close(); }
  });
});
