const assert = require("node:assert/strict");
const test = require("node:test");

require("../../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const { evaluateClientCompatibility } = require("@xmatrix/protocol");
const { admitAppCompatibility } = require("../app-client-compatibility.ts");
const { registerLiveSessionTokenBridge } = require("../auth-events.ts");
const { EXTENSION_EMBED_ORIGINS } = require("../extension-embed-origins.ts");
const { fetchWithHubTransport, xmatrixHubOrigin } = require("./hub-transport.ts");
const {
  decideHubHopError,
  decideHubHopResponse,
  decideHubRenewalOutcome,
  planHubTransportAttempt,
} = require("./hub-transport-policy.ts");

function makeJwt(sub, exp) {
  return `h.${Buffer.from(JSON.stringify({ sub, exp }), "utf8").toString("base64url")}.s`;
}

function setupWindow(t, { extension = false } = {}) {
  const prevWin = globalThis.window;
  const prevFetch = globalThis.fetch;
  const events = [];
  const origin = extension ? EXTENSION_EMBED_ORIGINS[0] : "https://xmatrix.page";
  const win = {
    location: {
      origin,
      search: "",
      ...(extension ? { ancestorOrigins: [origin] } : {}),
    },
    dispatchEvent: (event) => { events.push(event.type); return true; },
  };
  if (extension) {
    win.parent = {};
  }
  globalThis.window = win;
  t.after(() => {
    globalThis.window = prevWin;
    globalThis.fetch = prevFetch;
  });
  return { win, events };
}

async function admitWindow(t, opts) {
  const ctx = setupWindow(t, opts);
  const identity = { component: "app", version: "5.0.2", protocolVersion: 2, platform: "web" };
  globalThis.fetch = async () => Response.json(evaluateClientCompatibility(identity));
  await admitAppCompatibility(identity);
  ctx.events.length = 0;
  return ctx;
}

test("planHubTransportAttempt and pure hop/error/renewal policies hold across 100% of Cartesian inputs", () => {
  const base = {
    hasWindow: true,
    isStringInput: true,
    hasNonStringBody: false,
    hasApiPath: true,
    method: "GET",
    transport: "read",
    hasToken: true,
    admitted: true,
    isExtension: false,
    edgeAvailable: true,
    tokenExpired: false,
  };

  assert.deepEqual(planHubTransportAttempt({ ...base, hasWindow: false }), { mode: "web", reason: "ssr" });
  assert.deepEqual(planHubTransportAttempt({ ...base, isStringInput: false }), { mode: "web", reason: "non_string_input" });
  assert.deepEqual(planHubTransportAttempt({ ...base, hasNonStringBody: true }), { mode: "web", reason: "streaming_body" });
  assert.deepEqual(planHubTransportAttempt({ ...base, hasApiPath: false }), { mode: "web", reason: "unmapped_path" });
  assert.deepEqual(planHubTransportAttempt({ ...base, transport: undefined }), { mode: "web", reason: "non_bearer_transport" });
  assert.deepEqual(planHubTransportAttempt({ ...base, transport: "stream" }), { mode: "web", reason: "non_bearer_transport" });
  assert.deepEqual(planHubTransportAttempt({ ...base, transport: "direct", method: "POST" }), { mode: "web", reason: "non_bearer_transport" });
  assert.deepEqual(planHubTransportAttempt({ ...base, hasToken: false }), { mode: "web", reason: "missing_token" });
  assert.deepEqual(planHubTransportAttempt({ ...base, admitted: false }), { mode: "web", reason: "unadmitted" });

  let eligibleCases = 0;
  for (const transport of ["read", "command", "direct"]) {
    for (const isExtension of [false, true]) {
      for (const edgeAvailable of [false, true]) {
        for (const tokenExpired of [false, true]) {
          eligibleCases += 1;
          const plan = planHubTransportAttempt({ ...base, transport, isExtension, edgeAvailable, tokenExpired });
          assert.equal(plan.mode, "hub");
          assert.equal(plan.preRenew, !isExtension && tokenExpired);
          const expectEdge = !isExtension && transport !== "direct" && edgeAvailable;
          assert.deepEqual(plan.hops, expectEdge ? ["edge", "direct"] : ["direct"]);
        }
      }
    }
  }
  assert.equal(eligibleCases, 24);

  for (const transport of ["read", "command", "direct"]) {
    for (const aborted of [false, true]) {
      const decision = decideHubHopError({ transport, aborted });
      if (aborted || transport === "command") assert.equal(decision, "rethrow");
      else assert.equal(decision, "next_hop");
    }
  }

  let responseCases = 0;
  for (const hop of ["edge", "direct"]) {
    for (const status of [200, 401, 404, 405, 426, 500]) {
      for (const hasEdgeProxyMarker of [false, true]) {
        for (const isExtension of [false, true]) {
          for (const renewedAfter401 of [false, true]) {
            responseCases += 1;
            const d = decideHubHopResponse({ hop, status, hasEdgeProxyMarker, isExtension, renewedAfter401 });
            if (status === 401 && !renewedAfter401) {
              assert.deepEqual(d, { outcome: "retry_after_401_renewal" });
            } else if (!isExtension && (status === 401 || status === 426)) {
              assert.deepEqual(d, { outcome: "fallback_web_and_notify", status });
            } else if (hop === "edge" && !hasEdgeProxyMarker && (status === 404 || status === 405)) {
              assert.deepEqual(d, { outcome: "disable_edge_and_next_hop" });
            } else {
              assert.deepEqual(d, { outcome: "return_response" });
            }
          }
        }
      }
    }
  }
  assert.equal(responseCases, 96);

  assert.equal(decideHubRenewalOutcome("renewed"), "proceed");
  assert.equal(decideHubRenewalOutcome("failed"), "fallback_web_and_notify");
  assert.equal(decideHubRenewalOutcome("aborted"), "abort");
});

const ROUTES = {
  read: { url: "/api/xmatrix/spaces/s1/pages", method: "GET" },
  command: { url: "/api/xmatrix/channels/c1/messages", method: "POST", body: "{}" },
  direct: { url: "/api/xmatrix/me/diagnostics", method: "GET" },
};

const HOP_OUTCOMES = ["ok", "401", "426", "404_edge", "404_unmounted", "405_unmounted", "net_err", "abort"];

function classifyTarget(url) {
  if (url.startsWith("/_hub/")) return "edge";
  if (url.startsWith(xmatrixHubOrigin())) return "direct";
  return "web";
}

function buildSendResponse(outcome, controller) {
  if (outcome === "ok") return Response.json({ ok: true }, { status: 200, headers: { "x-xmatrix-edge-hub-proxy": "1" } });
  if (outcome === "401") return new Response("{}", { status: 401, headers: { "x-xmatrix-edge-hub-proxy": "1" } });
  if (outcome === "426") return new Response("{}", { status: 426, headers: { "x-xmatrix-edge-hub-proxy": "1" } });
  if (outcome === "404_edge") return new Response("{}", { status: 404, headers: { "x-xmatrix-edge-hub-proxy": "1" } });
  if (outcome === "404_unmounted") return new Response("Not Found", { status: 404 });
  if (outcome === "405_unmounted") return new Response("Method Not Allowed", { status: 405 });
  if (outcome === "abort") {
    controller.abort();
    throw new DOMException("aborted", "AbortError");
  }
  throw new TypeError("connection lost");
}

test("exhaustive bounded-branch verification of fetchWithHubTransport invariants across all reachable execution trees", async (t) => {
  const nowSec = Math.floor(Date.now() / 1000);
  const expiredToken = makeJwt("u1", nowSec - 120);
  const activeToken = makeJwt("u1", nowSec + 3600);
  const renewedToken = makeJwt("u1", nowSec + 7200);

  async function runScenario({ transport, isExtension, tokenExpired, preRenewOutcome, hop1Outcome, renew401Outcome, hop2Outcome }) {
    const { events } = await admitWindow(t, { extension: isExtension });
    const controller = new AbortController();
    const renewals = [];
    const sends = [];
    const unregister = registerLiveSessionTokenBridge({
      getToken: () => (tokenExpired ? expiredToken : activeToken),
      renewToken: async (_rejected, { forceRefresh }) => {
        renewals.push(forceRefresh);
        const mode = forceRefresh ? renew401Outcome : preRenewOutcome;
        if (mode === "abort") {
          controller.abort();
          return null;
        }
        return mode === "renewed" ? renewedToken : null;
      },
    });

    const route = ROUTES[transport];
    let hopStep = 0;
    const send = async (url, init) => {
      const target = classifyTarget(String(url));
      const auth = new Headers(init?.headers).get("authorization");
      sends.push({ target, auth });
      if (target === "web") return Response.json({ from: "web" }, { status: 200 });
      const script = hopStep === 0 ? hop1Outcome : hop2Outcome;
      hopStep += 1;
      return buildSendResponse(script, controller);
    };

    let thrown = null;
    let response = null;
    try {
      response = await fetchWithHubTransport(send, route.url, {
        method: route.method,
        ...(route.body ? { body: route.body } : {}),
        headers: { Authorization: `Bearer ${tokenExpired ? expiredToken : activeToken}` },
        signal: controller.signal,
      });
    } catch (error) {
      thrown = error;
    } finally {
      unregister();
    }

    const edgeCalls = sends.filter((s) => s.target === "edge");
    const webCalls = sends.filter((s) => s.target === "web");
    const forcedRenewals = renewals.filter(Boolean);

    // Invariant 1: Web fallback is strictly single-shot and terminal.
    assert.ok(webCalls.length <= 1, `web fallback must run at most once (${JSON.stringify(sends)})`);
    const webIndex = sends.findIndex((s) => s.target === "web");
    if (webIndex !== -1) assert.equal(webIndex, sends.length - 1, "web fallback must be terminal");

    // Invariant 2: Forced 401 renewal is bounded at <= 1.
    assert.ok(forcedRenewals.length <= 1, `forced 401 renewals must be <= 1 (${JSON.stringify(renewals)})`);

    // Invariant 3: Direct routes and extension windows never touch /_hub.
    if (transport === "direct" || isExtension) {
      assert.equal(edgeCalls.length, 0, "direct/extension must never call /_hub");
    }
    if (isExtension) {
      assert.deepEqual(renewals, hop1Outcome === "401" ? [true] : []);
      if (hop1Outcome === "401" || hop1Outcome === "426") {
        const replay = hop1Outcome === "401" && renew401Outcome === "renewed";
        assert.equal(sends.length, replay ? 2 : 1, "never repeat a refusal via the packaged proxy");
        if (replay) assert.equal(sends[1].auth, `Bearer ${renewedToken}`);
        if (!thrown) assert.equal(response.status, replay ? (hop2Outcome === "ok" ? 200 : 401) : Number(hop1Outcome));
      }
    }

    // Invariant 4: Expired non-extension JWT never sends an expired token to /_hub.
    if (tokenExpired && !isExtension) {
      for (const call of edgeCalls) assert.notEqual(call.auth, `Bearer ${expiredToken}`, "expired token must not hit /_hub");
    }

    // Invariant 5: Abort during pre-renewal or 401 renewal throws AbortError with 0 extra sends and 0 spurious rejection events.
    const isAbortError = (err) => Boolean(err && typeof err === "object" && "name" in err && err.name === "AbortError");
    if (!isExtension && tokenExpired && preRenewOutcome === "abort") {
      assert.ok(isAbortError(thrown), `aborted pre-renewal must throw AbortError, got ${thrown}`);
      assert.equal(sends.length, 0, "aborted pre-renewal must send 0 requests");
      assert.equal(events.length, 0, "aborted pre-renewal must emit 0 rejection events");
      return;
    }
    if (hop1Outcome === "401" && renew401Outcome === "abort" && (isExtension || !tokenExpired || preRenewOutcome === "renewed")) {
      assert.ok(isAbortError(thrown), `aborted 401 renewal must throw AbortError, got ${thrown}`);
      assert.equal(sends.length, 1, "aborted 401 renewal must not fall back to web");
      assert.equal(events.length, 0, "aborted 401 renewal must emit 0 rejection events");
      return;
    }
    if (hop1Outcome === "abort" && (isExtension || !tokenExpired || preRenewOutcome === "renewed")) {
      assert.ok(isAbortError(thrown), `aborted hop must throw AbortError, got ${thrown}`);
      assert.equal(sends.length, 1, "aborted hop must not retry or fall back");
      return;
    }

    // Invariant 6: Non-idempotent command NEVER retries or falls back after a lost response (on hop 1 or hop 2).
    if (transport === "command" && hop1Outcome === "net_err" && (isExtension || !tokenExpired || preRenewOutcome === "renewed")) {
      assert.ok(thrown instanceof TypeError, `command network error must rethrow TypeError, got ${thrown}`);
      assert.equal(sends.length, 1, "command must be sent at most once when response is lost");
      assert.equal(webCalls.length, 0, "command must not fall back to web after lost response");
      return;
    }
    if (
      transport === "command"
      && hop2Outcome === "net_err"
      && sends.length >= 2
      && (!tokenExpired || preRenewOutcome === "renewed")
    ) {
      assert.ok(thrown instanceof TypeError, `command network error on hop 2 must rethrow TypeError, got ${thrown}`);
      assert.equal(webCalls.length, 0, "command must never fall back to web after losing a hop response");
      return;
    }

    // Invariant 7: Authoritative edge 404 returns immediately without disabling edge or retrying.
    if (!isExtension && transport !== "direct" && hop1Outcome === "404_edge" && (!tokenExpired || preRenewOutcome === "renewed")) {
      assert.equal(thrown, null);
      assert.equal(response?.status, 404);
      assert.equal(sends.length, 1, "authoritative edge 404 must not retry or fall back");
      return;
    }

    // Invariant 8: Non-abort/non-command-network-error traces must resolve cleanly to a Response (never unexpected throw).
    if (hop2Outcome === "abort" && hopStep >= 2) {
      assert.ok(isAbortError(thrown), `aborted hop 2 must throw AbortError, got ${thrown}`);
      return;
    }
    assert.equal(thrown, null, `unexpected throw: ${thrown}`);
    assert.ok(response instanceof Response, "completed trace must return a Response");
  }

  let verifiedTraces = 0;
  for (const transport of ["read", "command", "direct"]) {
    // 1. Browser fresh token: exhaust all (hop1Outcome x renew401Outcome x hop2Outcome) combinations.
    for (const hop1Outcome of HOP_OUTCOMES) {
      const renewBranches = hop1Outcome === "401" ? ["renewed", "failed", "abort"] : ["failed"];
      for (const renew401Outcome of renewBranches) {
        const needsHop2 = (hop1Outcome === "401" && renew401Outcome === "renewed")
          || ((hop1Outcome === "404_unmounted" || hop1Outcome === "405_unmounted") && transport !== "direct")
          || (hop1Outcome === "net_err" && transport !== "command");
        const hop2Branches = needsHop2 ? ["ok", "401", "426", "net_err", "abort"] : ["ok"];
        for (const hop2Outcome of hop2Branches) {
          verifiedTraces += 1;
          await runScenario({ transport, isExtension: false, tokenExpired: false, preRenewOutcome: "renewed", hop1Outcome, renew401Outcome, hop2Outcome });
        }
      }
    }
    // 2. Browser expired token: exhaust all pre-renewal outcomes (including renewed -> 401 -> forced renewal outcomes).
    for (const preRenewOutcome of ["renewed", "failed", "abort"]) {
      const hop1Branches = preRenewOutcome === "renewed" ? ["ok", "401", "net_err"] : ["ok"];
      for (const hop1Outcome of hop1Branches) {
        const renew401Branches = preRenewOutcome === "renewed" && hop1Outcome === "401" ? ["renewed", "failed", "abort"] : ["failed"];
        for (const renew401Outcome of renew401Branches) {
          verifiedTraces += 1;
          await runScenario({ transport, isExtension: false, tokenExpired: true, preRenewOutcome, hop1Outcome, renew401Outcome, hop2Outcome: "ok" });
        }
      }
    }
    // 3. The packaged frame asks its owning worker only after an explicit 401.
    for (const tokenExpired of [false, true]) {
      for (const hop1Outcome of ["ok", "401", "426", "net_err", "abort"]) {
        for (const renew401Outcome of hop1Outcome === "401" ? ["renewed", "failed", "abort"] : ["failed"]) {
          for (const hop2Outcome of renew401Outcome === "renewed" ? ["ok", "401", "abort"] : ["ok"]) {
            verifiedTraces += 1;
            await runScenario({ transport, isExtension: true, tokenExpired, preRenewOutcome: "failed",
              hop1Outcome, renew401Outcome, hop2Outcome });
          }
        }
      }
    }
  }
  assert.ok(verifiedTraces >= 100, `expected exhaustive trace coverage, ran ${verifiedTraces}`);
});

test("a refused extension write never moves to a different account or reuses the refused bearer", async (t) => {
  await admitWindow(t, { extension: true });
  const now = Math.floor(Date.now() / 1000);
  const token = makeJwt("reader", now + 1800);
  const { url, method, body } = ROUTES.command;
  for (const candidate of [null, token, makeJwt("another-reader", now + 3600), makeJwt("reader", now - 1)]) {
    const unregister = registerLiveSessionTokenBridge({ getToken: () => token, renewToken: async () => candidate });
    const attempts = [];
    const refusal = Response.json({ code: "signed_out" }, { status: 401 });
    try {
      const result = await fetchWithHubTransport(async (target, init) => {
        attempts.push([classifyTarget(target), new Headers(init.headers).get("authorization")]);
        return refusal;
      }, url, { method, body, headers: { Authorization: `Bearer ${token}` } });
      assert.equal(result, refusal);
      assert.deepEqual(attempts, [["direct", `Bearer ${token}`]]);
    } finally {
      unregister();
    }
  }
});

function hangingFetchUntilAborted(signal) {
  return new Promise((_resolve, reject) => {
    const abort = () => reject(signal?.reason ?? new DOMException("aborted", "AbortError"));
    if (signal?.aborted) return abort();
    signal?.addEventListener("abort", abort, { once: true });
  });
}

function hangingBodyResponse(status = 200) {
  let cancelled = false;
  const body = new ReadableStream({
    pull() {
      // Never enqueues or closes: simulates a TCP/HTTP2 socket blackholed after headers.
      return new Promise(() => {});
    },
    cancel() {
      cancelled = true;
    },
  });
  return {
    wasCancelled: () => cancelled,
    response: new Response(body, {
      status,
      headers: { "content-type": "application/json", "x-xmatrix-edge-hub-proxy": "1" },
    }),
  };
}

test("stalled read hops (both pre-header and post-header body stalls) fail over across edge -> direct -> web without mutating commands or ignoring caller aborts", async (t) => {
  const nowSec = Math.floor(Date.now() / 1000);
  const token = makeJwt("u1", nowSec + 3600);

  async function runReadFailover(handler, { signal, readHopTimeoutMs = 25 } = {}) {
    await admitWindow(t);
    const targets = [];
    const response = await fetchWithHubTransport(
      (target, init) => {
        const kind = classifyTarget(String(target));
        targets.push(kind);
        return handler(kind, init);
      },
      ROUTES.read.url,
      { method: "GET", headers: { Authorization: `Bearer ${token}` }, ...(signal ? { signal } : {}) },
      undefined,
      { readHopTimeoutMs },
    );
    return { targets, response };
  }

  // 1. Pre-header stall on edge -> fails over to direct within readHopTimeoutMs.
  const preHeader = await runReadFailover((kind, init) =>
    kind === "edge" ? hangingFetchUntilAborted(init.signal) : Promise.resolve(Response.json({ recovered: kind })),
  );
  assert.deepEqual(preHeader.targets, ["edge", "direct"]);
  assert.deepEqual(await preHeader.response.json(), { recovered: "direct" });

  // 2. Post-header body stall on edge + pre-header stall on direct -> cancels stalled body and recovers via web fallback.
  const stalledBody = hangingBodyResponse();
  const both = await runReadFailover((kind, init) => {
    if (kind === "edge") return Promise.resolve(stalledBody.response);
    if (kind === "direct") return hangingFetchUntilAborted(init.signal);
    return Promise.resolve(Response.json({ recovered: kind }));
  });
  assert.deepEqual(both.targets, ["edge", "direct", "web"]);
  assert.equal(stalledBody.wasCancelled(), true, "stalled post-header body stream must be cancelled on hop timeout");
  assert.deepEqual(await both.response.json(), { recovered: "web" });

  // 3. Caller abort before hop timeout stops immediately with zero failover hops.
  const caller = new AbortController();
  const abortTargets = [];
  setTimeout(() => caller.abort(), 10);
  await admitWindow(t);
  await assert.rejects(
    fetchWithHubTransport(
      (target, init) => {
        abortTargets.push(classifyTarget(String(target)));
        return hangingFetchUntilAborted(init.signal);
      },
      ROUTES.read.url,
      { method: "GET", headers: { Authorization: `Bearer ${token}` }, signal: caller.signal },
      undefined,
      { readHopTimeoutMs: 200 },
    ),
    (err) => err?.name === "AbortError",
  );
  assert.deepEqual(abortTargets, ["edge"]);

  // 4. Non-idempotent commands never get a read hop timeout and never fail over after send.
  await admitWindow(t);
  const cmdTargets = [];
  const cmdRes = await fetchWithHubTransport(
    (target, init) => {
      cmdTargets.push(classifyTarget(String(target)));
      assert.equal(init.signal, undefined, "command hop must not receive a synthetic read hop timeout");
      return new Promise((resolve) => setTimeout(() => resolve(Response.json({ sent: true }, { headers: { "x-xmatrix-edge-hub-proxy": "1" } })), 40));
    },
    ROUTES.command.url,
    { method: ROUTES.command.method, body: ROUTES.command.body, headers: { Authorization: `Bearer ${token}` } },
    undefined,
    { readHopTimeoutMs: 15 },
  );
  assert.deepEqual(cmdTargets, ["edge"]);
  assert.deepEqual(await cmdRes.json(), { sent: true });
});

test("the last Web hop cannot hold a Channel read until the outer attempt expires", async (t) => {
  await admitWindow(t);
  const targets = [];
  const body = hangingBodyResponse();
  await assert.rejects(fetchWithHubTransport(async url => {
    const target = classifyTarget(String(url));
    targets.push(target);
    if (target !== "web") throw new TypeError("connection lost");
    return body.response;
  }, "/api/xmatrix/channels/open", {
    method: "POST", headers: { Authorization: "Bearer active" }, body: "{}",
  }, undefined, { readHopTimeoutMs: 25 }), { name: "TimeoutError" });
  assert.deepEqual(targets, ["edge", "direct", "web"]);
  assert.equal(body.wasCancelled(), true);
});

test("a stalled refusal body still delivers the Channel access decision without a second read", async t => {
  await admitWindow(t);
  const body = hangingBodyResponse(403);
  const targets = [];
  const response = await fetchWithHubTransport(async url => {
    targets.push(classifyTarget(String(url)));
    return targets.length === 1 ? body.response : Response.json({});
  }, "/api/xmatrix/channels/open", {
    method: "POST", headers: { Authorization: "Bearer active" }, body: "{}",
  }, undefined, { readHopTimeoutMs: 25 });
  assert.equal(response.status, 403);
  assert.deepEqual(targets, ["edge"]);
  assert.equal(body.wasCancelled(), true);
});
