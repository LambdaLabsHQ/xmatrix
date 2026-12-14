const assert = require("node:assert/strict");
const test = require("node:test");

require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

test("a 401 to a request that sent the token renews it; other refusals do not", async (t) => {
  const events = [];
  const win = new EventTarget();
  win.addEventListener("xmatrix:auth-token-rejected", () => events.push("renew"));
  globalThis.window = win;
  t.after(() => { delete globalThis.window; });
  const { xmatrixRawResponse, xmatrixApiRequest } = require("./query/api-client.ts");
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  let status = 401;
  globalThis.fetch = async () => new Response("{}", { status });

  await xmatrixRawResponse("/api/x", { headers: { Authorization: "Bearer stale" } });
  assert.deepEqual(events, ["renew"]);
  await xmatrixRawResponse("/api/session");
  assert.deepEqual(events, ["renew"], "a cookie session read is not a stale bearer token");
  await assert.rejects(xmatrixApiRequest({ url: "/api/x", token: "stale" }));
  assert.deepEqual(events, ["renew", "renew"]);
  status = 403;
  await xmatrixRawResponse("/api/x", { headers: { Authorization: "Bearer fine" } });
  assert.deepEqual(events, ["renew", "renew"], "a refusal is not a stale token");
});

function jwt(claims) {
  return `h.${Buffer.from(JSON.stringify(claims), "utf8").toString("base64url")}.s`;
}

test("sameSubjectReplacementJwt upgrades only matching-subject unexpired JWTs", () => {
  const { sameSubjectReplacementJwt } = require("./auth-events.ts");
  const now = 10_000;
  const expiredU1 = jwt({ sub: "u1", exp: 9_900 });
  const freshU1 = jwt({ sub: "u1", exp: 13_600 });
  const freshU1SameExpDifferentSig = `h.${Buffer.from(JSON.stringify({ sub: "u1", exp: 13_600 }), "utf8").toString("base64url")}.s2`;
  const freshU2 = jwt({ sub: "u2", exp: 13_600 });
  const stillExpiredU1 = jwt({ sub: "u1", exp: 9_999 });

  assert.equal(sameSubjectReplacementJwt(expiredU1, freshU1, { nowSeconds: now }), freshU1);
  assert.equal(sameSubjectReplacementJwt(expiredU1, freshU2, { nowSeconds: now }), null, "never crosses accounts");
  assert.equal(sameSubjectReplacementJwt(expiredU1, stillExpiredU1, { nowSeconds: now }), null, "never adopts an expired token");
  assert.equal(sameSubjectReplacementJwt("opaque-token", freshU1, { nowSeconds: now }), null, "opaque tokens stay untouched");
  assert.equal(
    sameSubjectReplacementJwt(freshU1, freshU1SameExpDifferentSig, { requireStrictlyLaterExp: true, nowSeconds: now }),
    null,
    "strict upgrade requires later exp",
  );
  assert.equal(
    sameSubjectReplacementJwt(freshU1, freshU1SameExpDifferentSig, { requireStrictlyLaterExp: false, nowSeconds: now }),
    freshU1SameExpDifferentSig,
    "forced 401 rotation accepts distinct same-exp unexpired JWT",
  );
});

function createRenewerFixture(startMs) {
  const { createSessionTokenRenewer } = require("./auth-events.ts");
  let clockMs = startMs;
  const nowSec = Math.floor(clockMs / 1000);
  const expired = jwt({ sub: "u1", exp: nowSec - 60 });
  const fresh1 = jwt({ sub: "u1", exp: nowSec + 3600 });
  const fresh2 = jwt({ sub: "u1", exp: nowSec + 7200 });
  let current = expired;
  const calls = [];
  let load = async ({ forceRefresh }) => {
    calls.push(forceRefresh);
    current = fresh1;
    return fresh1;
  };
  const renew = createSessionTokenRenewer({
    getCurrentToken: () => current,
    loadSession: (opts) => load(opts),
    isTransientError: (e) => e instanceof Error && e.message === "transient",
    now: () => clockMs,
    forceRefreshCooldownMs: 10_000,
  });
  return {
    expired,
    fresh1,
    fresh2,
    calls,
    renew,
    advance: (ms) => { clockMs += ms; },
    setCurrent: (token) => { current = token; },
    setLoader: (fn) => { load = fn; },
  };
}

test("createSessionTokenRenewer coalesces concurrent renewals, tries non-forced first, and never locks out on transient errors", async () => {
  const fx = createRenewerFixture(10_000_000);

  // 1. Concurrent waking callers share ONE non-forced renewal (edge cookie fast-path first).
  let release;
  fx.setLoader(({ forceRefresh }) => new Promise((resolve) => {
    fx.calls.push(forceRefresh);
    release = () => { fx.setCurrent(fx.fresh1); resolve(fx.fresh1); };
  }));
  const pending = Promise.all([
    fx.renew(fx.expired, { forceRefresh: false }),
    fx.renew(fx.expired, { forceRefresh: false }),
    fx.renew(fx.expired, { forceRefresh: false }),
  ]);
  release();
  assert.deepEqual(await pending, [fx.fresh1, fx.fresh1, fx.fresh1]);
  assert.deepEqual(fx.calls, [false]);

  // 2. A later stale closure requesting renewal for `expired` returns `fresh1` in 0 calls.
  assert.equal(await fx.renew(fx.expired, { forceRefresh: false }), fx.fresh1);
  assert.deepEqual(fx.calls, [false]);

  // 3. Transient failure on forced 401 renewal does NOT lock out the next retry for 10s.
  fx.calls.length = 0;
  let attempts = 0;
  fx.setLoader(async ({ forceRefresh }) => {
    fx.calls.push(forceRefresh);
    attempts += 1;
    if (attempts === 1) throw new Error("transient");
    fx.setCurrent(fx.fresh2);
    return fx.fresh2;
  });
  assert.equal(await fx.renew(fx.fresh1, { forceRefresh: true }), null);
  fx.advance(500); // still well inside 10s
  assert.equal(await fx.renew(fx.fresh1, { forceRefresh: true }), fx.fresh2);
  assert.deepEqual(fx.calls, [true, true]);

  // 4. After a successful forced refresh, immediate repeated forced rejections respect cooldown.
  fx.calls.length = 0;
  fx.setLoader(async ({ forceRefresh }) => {
    fx.calls.push(forceRefresh);
    return fx.fresh2;
  });
  fx.advance(1_000);
  assert.equal(await fx.renew(fx.fresh2, { forceRefresh: true }), null);
  assert.deepEqual(fx.calls, [], "cooldown suppresses tight forced refresh loop");
});

test("createSessionTokenRenewer shares non-forced->forced escalation and transient failure across 8 concurrent callers", async () => {
  const fx = createRenewerFixture(20_000_000);
  fx.setLoader(async ({ forceRefresh }) => {
    fx.calls.push(forceRefresh);
    await new Promise((resolve) => setTimeout(resolve, 5));
    if (!forceRefresh) return fx.expired; // non-forced still stale -> must escalate inside same shared attempt
    fx.setCurrent(fx.fresh1);
    return fx.fresh1;
  });

  // 8 concurrent expired callers: non-forced returns old token, forced succeeds -> ALL 8 receive fresh1.
  const escalated = await Promise.all(
    Array.from({ length: 8 }, () => fx.renew(fx.expired, { forceRefresh: false })),
  );
  assert.deepEqual(escalated, Array(8).fill(fx.fresh1));
  assert.deepEqual(fx.calls, [false, true], "exactly one non-forced and one forced refresh shared across all 8 callers");

  // 8 concurrent forced callers hitting a transient error -> exactly 1 loadSession call (no 8x cascade).
  fx.advance(15_000);
  fx.calls.length = 0;
  fx.setLoader(async ({ forceRefresh }) => {
    fx.calls.push(forceRefresh);
    await new Promise((resolve) => setTimeout(resolve, 5));
    throw new Error("transient");
  });
  const failed = await Promise.all(
    Array.from({ length: 8 }, () => fx.renew(fx.fresh1, { forceRefresh: true })),
  );
  assert.deepEqual(failed, Array(8).fill(null));
  assert.deepEqual(fx.calls, [true], "transient error is shared across all 8 concurrent callers without cascading");

  // Next retry after transient error still succeeds immediately without 10s lockout.
  fx.advance(200);
  fx.calls.length = 0;
  fx.setLoader(async ({ forceRefresh }) => {
    fx.calls.push(forceRefresh);
    fx.setCurrent(fx.fresh2);
    return fx.fresh2;
  });
  assert.equal(await fx.renew(fx.fresh1, { forceRefresh: true }), fx.fresh2);
  assert.deepEqual(fx.calls, [true]);
});
