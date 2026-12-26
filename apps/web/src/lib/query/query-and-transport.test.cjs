"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const test = require("node:test");
const { QueryClient, QueryObserver } = require("@tanstack/react-query");
const { evaluateClientCompatibility } = require("@xmatrix/protocol");
const { HUB_TRANSPORT_ROUTES } = require("@xmatrix/protocol/hub-transport");
const { patchGlobals } = require("../test-fixtures.cjs");

require("../../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const { registerAppCompatibilityEnsurer } = require("../app-admission.ts");
const { admitAppCompatibility, ensureAppCompatibilityAdmitted } = require("../app-client-compatibility.ts");
const { registerLiveSessionTokenBridge } = require("../auth-events.ts");
const { EXTENSION_EMBED_ORIGINS } = require("../extension-embed-origins.ts");
const { userErrorMessage } = require("../user-facing-error.ts");
const {
  XMatrixApiError,
  errorFromResponse,
  isTransientFailure,
  requireField,
  requireJson,
  shouldRetryXMatrixQuery,
  withAttemptTimeout,
  xmatrixApiRequest,
  xmatrixQueryRawResponse,
  xmatrixRawResponse,
  xmatrixRetryDelayMs,
} = require("./api-client.ts");
const { untilCallerAborts } = require("./caller-abort.ts");
const { boundIdleFlowLayout, flowLayoutRetention } = require("./flow-layout-retention.ts");
const { hubReadResponse, xmatrixHubRead } = require("./hub-read.ts");
const { fetchWithHubTransport, xmatrixHubOrigin } = require("./hub-transport.ts");
const {
  decideHubHopError,
  decideHubHopResponse,
  decideHubRenewalOutcome,
  planHubTransportAttempt,
} = require("./hub-transport-policy.ts");
const { queryMountKey } = require("./query-provider.tsx");

const HUB = "https://xmatrix-hub.xmatrix.sh";
const IDENTITY = { component: "app", version: "5.0.2", protocolVersion: 2, platform: "web" };
const makeJwt = (sub, exp) =>
  `h.${Buffer.from(JSON.stringify({ sub, exp }), "utf8").toString("base64url")}.s`;

function setupBrowser(t, { origin = "https://xmatrix.page", extension = false } = {}) {
  const events = [];
  const effectiveOrigin = extension ? EXTENSION_EMBED_ORIGINS[0] : origin;
  const win = {
    location: {
      origin: effectiveOrigin,
      search: "",
      ...(extension ? { ancestorOrigins: [effectiveOrigin] } : {}),
    },
    ...(extension ? { parent: {} } : {}),
    dispatchEvent: (ev) => {
      events.push(ev.type);
      return true;
    },
  };
  const restore = patchGlobals({ window: win });
  t.after(restore);
  return { win, events };
}

function serveFetch(t, handler) {
  const requests = [];
  const restore = patchGlobals({
    fetch: async (url, init = {}) => {
      requests.push({
        url: String(url),
        headers: new Headers(init.headers),
        credentials: init.credentials,
      });
      return handler(String(url), init);
    },
  });
  t.after(restore);
  return requests;
}

async function admitBrowser(t, opts = {}) {
  const ctx = setupBrowser(t, opts);
  serveFetch(t, () => Response.json(evaluateClientCompatibility(IDENTITY)));
  await admitAppCompatibility(IDENTITY);
  ctx.events.length = 0;
  return ctx;
}

function hangingBodyResponse(status = 200) {
  let cancelled = false;
  const body = new ReadableStream({
    pull: () => new Promise(() => {}),
    cancel: () => {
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

function hangingFetch(signal) {
  return new Promise((_res, rej) => {
    const abort = () => rej(signal?.reason ?? new DOMException("aborted", "AbortError"));
    if (signal?.aborted) return abort();
    signal?.addEventListener("abort", abort, { once: true });
  });
}

test("xmatrixHubRead and api-client route via /_hub edge, direct Hub, Web fallback, and token renewal", async (t) => {
  const read = (signal) =>
    xmatrixHubRead({
      hubPath: "/api/spaces/s1/pages",
      webUrl: "/api/xmatrix/spaces/s1/pages",
      token: "token-1",
      signal,
    });

  // Unadmitted goes through Web; admitted prefers /_hub edge passthrough
  setupBrowser(t);
  let reqs = serveFetch(t, () => Response.json({ pages: [] }));
  assert.deepEqual(await read(), { pages: [] });
  assert.deepEqual(reqs.map((r) => r.url), ["/api/xmatrix/spaces/s1/pages"]);

  await admitBrowser(t);
  let edge = () => Response.json({ pages: ["edge"] }, { headers: { "x-xmatrix-edge-hub-proxy": "1" } });
  let hub = () => Response.json({ pages: ["hub"] });
  reqs = serveFetch(t, (url, init) =>
    url.startsWith("/_hub/")
      ? edge(url, init)
      : new URL(url, "https://xmatrix.page").origin === HUB
        ? hub(url, init)
        : Response.json({ pages: ["web"] }),
  );
  assert.deepEqual(await read(), { pages: ["edge"] });
  assert.equal(reqs[0].credentials, "omit");

  // Edge 401/426 falls back to Web; edge 404 is authoritative; unmounted 404 remembers direct Hub
  for (const status of [401, 426]) {
    edge = () => new Response("{}", { status, headers: { "x-xmatrix-edge-hub-proxy": "1" } });
    reqs.length = 0;
    assert.deepEqual(await read(), { pages: ["web"] });
    assert.deepEqual(reqs.map((r) => r.url), ["/_hub/api/spaces/s1/pages", "/api/xmatrix/spaces/s1/pages"]);
  }
  edge = () =>
    Response.json(
      { error: "missing", code: "page_not_found" },
      { status: 404, headers: { "x-xmatrix-edge-hub-proxy": "1" } },
    );
  await assert.rejects(read(), (err) => err.status === 404 && err.code === "page_not_found");

  edge = () => new Response("Not Found", { status: 404 });
  reqs.length = 0;
  assert.deepEqual(await read(), { pages: ["hub"] });
  reqs.length = 0;
  assert.deepEqual(await read(), { pages: ["hub"] });
  assert.deepEqual(reqs.map((r) => r.url), [`${HUB}/api/spaces/s1/pages`]);

  // Transport classification & single-shot commands
  await admitBrowser(t);
  const headers = { Authorization: "Bearer token-1" };
  reqs = serveFetch(t, () => Response.json({}, { headers: { "x-xmatrix-edge-hub-proxy": "1" } }));
  await xmatrixApiRequest({ url: "/api/xmatrix/me", token: "token-1" });
  await xmatrixRawResponse("/api/xmatrix/messages/search?query=hi&spaceId=s", { headers });
  await xmatrixQueryRawResponse("/api/xmatrix/machines/m1/resource-history?range=hour", { headers });
  assert.deepEqual(reqs.map((r) => r.url), [
    "/_hub/api/auth/me",
    "/_hub/api/messages/search?query=hi&spaceId=s",
    "/_hub/api/machines/m1/resource-history?range=hour",
  ]);
  reqs.length = 0;
  await xmatrixApiRequest({ url: "/api/xmatrix/channels/c1/settings-cards/m1", method: "PUT", token: "token-1", body: {} });
  await xmatrixRawResponse("/api/xmatrix/native-session", { headers });
  assert.equal(reqs.every((r) => !r.url.startsWith("/_hub/")), true);

  reqs = serveFetch(t, () => {
    throw new TypeError("connection lost");
  });
  for (const [method, transport, pattern] of HUB_TRANSPORT_ROUTES) {
    if (transport !== "command") continue;
    const p = pattern.replace(/:\w+/gu, "id");
    reqs.length = 0;
    await assert.rejects(
      xmatrixRawResponse(`/api/xmatrix/${p}`, {
        method,
        body: "{}",
        headers: { authorization: "Bearer token", "content-type": "application/json" },
      }),
      { code: "network_error" },
    );
    assert.deepEqual(reqs.map((r) => r.url), [`/_hub/api/${p}`]);
  }

  // Live token bridge: 0ms upgrade, account isolation, shared waking renewal, forced 401 rotation
  const nowSec = Math.floor(Date.now() / 1000);
  const expU1 = makeJwt("u1", nowSec - 120);
  const freshU1 = makeJwt("u1", nowSec + 3600);
  const rotU1 = makeJwt("u1", nowSec + 7200);
  const expU2 = makeJwt("u2", nowSec - 120);
  const url = "/api/xmatrix/channels/page?spaceId=s&view=intake";
  let liveToken = freshU1;
  const renewCalls = [];
  let renewImpl = async () => null;
  const unreg = registerLiveSessionTokenBridge({
    getToken: () => liveToken,
    renewToken: (rej, opts) => renewImpl(rej, opts),
  });
  t.after(unreg);

  reqs = serveFetch(t, (u, init) => {
    const auth = new Headers(init.headers).get("authorization");
    if (u.startsWith("/_hub/") && auth === `Bearer ${freshU1}`) {
      return Response.json({ ok: "fresh" }, { headers: { "x-xmatrix-edge-hub-proxy": "1" } });
    }
    if (u.startsWith("/_hub/") && auth === `Bearer ${rotU1}`) {
      return Response.json({ ok: "rotated" }, { headers: { "x-xmatrix-edge-hub-proxy": "1" } });
    }
    if (u.startsWith("/_hub/")) {
      return new Response("{}", { status: 401, headers: { "x-xmatrix-edge-hub-proxy": "1" } });
    }
    return Response.json({ ok: "web" });
  });
  assert.deepEqual(await xmatrixApiRequest({ url, token: expU1 }), { ok: "fresh" });
  assert.deepEqual(await xmatrixApiRequest({ url, token: expU2 }), { ok: "web" });

  liveToken = expU1;
  let shared = null;
  renewImpl = (_r, opts) => {
    if (!shared) {
      renewCalls.push(opts.forceRefresh);
      shared = Promise.resolve()
        .then(() => {
          liveToken = freshU1;
          return freshU1;
        })
        .finally(() => {
          shared = null;
        });
    }
    return shared;
  };
  const waking = await Promise.all(Array.from({ length: 4 }, () => xmatrixApiRequest({ url, token: expU1 })));
  assert.deepEqual(waking, Array(4).fill({ ok: "fresh" }));
  assert.deepEqual(renewCalls, [false]);

  const revoked = makeJwt("u1", nowSec + 1800);
  liveToken = revoked;
  renewCalls.length = 0;
  renewImpl = async (_r, opts) => {
    renewCalls.push(opts.forceRefresh);
    liveToken = rotU1;
    return rotU1;
  };
  assert.deepEqual(await xmatrixApiRequest({ url, token: revoked }), { ok: "rotated" });
  assert.deepEqual(renewCalls, [true]);

  // Switch checkpoint keepalive bypass & stalled /channels/open recovery
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await admitBrowser(t);
  reqs = serveFetch(t, (u, init) => {
    if (u === `${HUB}/api/observable/channel-switch-timing`) return new Response(null, { status: 204 });
    if (u === `${HUB}/api/channels/open`) return Response.json({ via: "direct" });
    return new Promise((res, rej) => {
      init.signal?.addEventListener("abort", () => rej(init.signal.reason), { once: true });
      setTimeout(() => res(Response.json({ via: "edge" })), 10_000);
    });
  });
  const opening = hubReadResponse({
    hubPath: "/api/channels/open",
    webUrl: "/api/xmatrix/channels/open",
    method: "POST",
    token: "token-1",
    body: { channelId: "small", includeOpenBundle: true },
    priority: "high",
  });
  await new Promise(setImmediate);
  t.mock.timers.tick(1_000);
  await xmatrixApiRequest({
    url: "/api/xmatrix/observable/channel-switch-timing",
    token: "token-1",
    method: "POST",
    keepalive: true,
    body: { waitingMs: 1000 },
  });
  t.mock.timers.tick(2_500);
  await new Promise(setImmediate);
  assert.deepEqual(await (await opening).json(), { via: "direct" });
});

test("hub-transport-policy Cartesian laws and fetchWithHubTransport execution-tree & stall invariants", async (t) => {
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
  for (const [patch, reason] of [
    [{ hasWindow: false }, "ssr"],
    [{ isStringInput: false }, "non_string_input"],
    [{ hasNonStringBody: true }, "streaming_body"],
    [{ hasApiPath: false }, "unmapped_path"],
    [{ transport: undefined }, "non_bearer_transport"],
    [{ hasToken: false }, "missing_token"],
    [{ admitted: false }, "unadmitted"],
  ]) {
    assert.deepEqual(planHubTransportAttempt({ ...base, ...patch }), { mode: "web", reason });
  }
  for (const transport of ["read", "command", "direct"]) {
    for (const isExtension of [false, true]) {
      for (const edgeAvailable of [false, true]) {
        for (const tokenExpired of [false, true]) {
          const plan = planHubTransportAttempt({ ...base, transport, isExtension, edgeAvailable, tokenExpired });
          assert.equal(plan.mode, "hub");
          assert.equal(plan.preRenew, !isExtension && tokenExpired);
          const expectEdge = !isExtension && transport !== "direct" && edgeAvailable;
          assert.deepEqual(plan.hops, expectEdge ? ["edge", "direct"] : ["direct"]);
        }
      }
    }
    for (const aborted of [false, true]) {
      assert.equal(decideHubHopError({ transport, aborted }), aborted || transport === "command" ? "rethrow" : "next_hop");
    }
  }
  for (const hop of ["edge", "direct"]) {
    for (const status of [200, 401, 404, 405, 426, 500]) {
      for (const hasEdgeProxyMarker of [false, true]) {
        for (const isExtension of [false, true]) {
          for (const renewedAfter401 of [false, true]) {
            const d = decideHubHopResponse({ hop, status, hasEdgeProxyMarker, isExtension, renewedAfter401 });
            if (status === 401 && !renewedAfter401) assert.deepEqual(d, { outcome: "retry_after_401_renewal" });
            else if (!isExtension && (status === 401 || status === 426)) {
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
  assert.equal(decideHubRenewalOutcome("renewed"), "proceed");
  assert.equal(decideHubRenewalOutcome("failed"), "fallback_web_and_notify");
  assert.equal(decideHubRenewalOutcome("aborted"), "abort");

  // Execution tree invariants + extension isolation + stalled read failover
  const nowSec = Math.floor(Date.now() / 1000);
  const expiredToken = makeJwt("u1", nowSec - 120);
  const activeToken = makeJwt("u1", nowSec + 3600);
  const renewedToken = makeJwt("u1", nowSec + 7200);
  const routes = {
    read: { url: "/api/xmatrix/spaces/s1/pages", method: "GET" },
    command: { url: "/api/xmatrix/channels/c1/messages", method: "POST", body: "{}" },
    direct: { url: "/api/xmatrix/me/diagnostics", method: "GET" },
  };
  const classify = (u) => (u.startsWith("/_hub/") ? "edge" : u.startsWith(xmatrixHubOrigin()) ? "direct" : "web");

  for (const transport of ["read", "command", "direct"]) {
    for (const isExtension of [false, true]) {
      for (const [tokenExpired, preRenew, hop1, renew401] of [
        [false, "renewed", "ok", "failed"],
        [false, "renewed", "401", "renewed"],
        [false, "renewed", "401", "abort"],
        [false, "renewed", "404_unmounted", "failed"],
        [false, "renewed", "net_err", "failed"],
        [true, "abort", "ok", "failed"],
      ]) {
        const { events } = await admitBrowser(t, { extension: isExtension });
        const ctrl = new AbortController();
        const sends = [];
        const unreg = registerLiveSessionTokenBridge({
          getToken: () => (tokenExpired ? expiredToken : activeToken),
          renewToken: async (_r, { forceRefresh }) => {
            const m = forceRefresh ? renew401 : preRenew;
            if (m === "abort") {
              ctrl.abort();
              return null;
            }
            return m === "renewed" ? renewedToken : null;
          },
        });
        let step = 0;
        let thrown = null;
        try {
          const r = routes[transport];
          await fetchWithHubTransport(
            async (u) => {
              const target = classify(String(u));
              sends.push(target);
              if (target === "web") return Response.json({ from: "web" });
              const sc = step++ === 0 ? hop1 : "ok";
              if (sc === "ok") return Response.json({ ok: true }, { headers: { "x-xmatrix-edge-hub-proxy": "1" } });
              if (sc === "401") return new Response("{}", { status: 401, headers: { "x-xmatrix-edge-hub-proxy": "1" } });
              if (sc === "404_unmounted") return new Response("nf", { status: 404 });
              throw new TypeError("lost");
            },
            r.url,
            {
              method: r.method,
              ...(r.body ? { body: r.body } : {}),
              headers: { Authorization: `Bearer ${tokenExpired ? expiredToken : activeToken}` },
              signal: ctrl.signal,
            },
          );
        } catch (err) {
          thrown = err;
        } finally {
          unreg();
        }
        assert.ok(sends.filter((s) => s === "web").length <= 1);
        if (transport === "direct" || isExtension) assert.equal(sends.includes("edge"), false);
        if (!isExtension && tokenExpired && preRenew === "abort") {
          assert.equal(thrown?.name, "AbortError");
          assert.equal(events.length, 0);
        } else if (transport === "command" && hop1 === "net_err") {
          assert.ok(thrown instanceof TypeError);
          assert.equal(sends.length, 1);
        }
      }
    }
  }

  // Stalled read failover across edge -> direct -> web, stalled last Web hop, and stalled 403 refusal
  await admitBrowser(t);
  const stalled = hangingBodyResponse();
  const targets = [];
  const recovered = await fetchWithHubTransport(
    (u, init) => {
      const k = classify(String(u));
      targets.push(k);
      if (k === "edge") return Promise.resolve(stalled.response);
      if (k === "direct") return hangingFetch(init.signal);
      return Promise.resolve(Response.json({ recovered: k }));
    },
    routes.read.url,
    { method: "GET", headers: { Authorization: `Bearer ${activeToken}` } },
    undefined,
    { readHopTimeoutMs: 25 },
  );
  assert.deepEqual(targets, ["edge", "direct", "web"]);
  assert.equal(stalled.wasCancelled(), true);
  assert.deepEqual(await recovered.json(), { recovered: "web" });

  await admitBrowser(t);
  const webStalled = hangingBodyResponse();
  await assert.rejects(
    fetchWithHubTransport(
      async (u) => (classify(String(u)) === "web" ? webStalled.response : Promise.reject(new TypeError("lost"))),
      "/api/xmatrix/channels/open",
      { method: "POST", headers: { Authorization: "Bearer active" }, body: "{}" },
      undefined,
      { readHopTimeoutMs: 25 },
    ),
    { name: "TimeoutError" },
  );
  assert.equal(webStalled.wasCancelled(), true);

  await admitBrowser(t);
  const refBody = hangingBodyResponse(403);
  const res403 = await fetchWithHubTransport(
    async () => refBody.response,
    "/api/xmatrix/channels/open",
    { method: "POST", headers: { Authorization: "Bearer active" }, body: "{}" },
    undefined,
    { readHopTimeoutMs: 25 },
  );
  assert.equal(res403.status, 403);
  assert.equal(refBody.wasCancelled(), true);

  // Edge timeout recovering on direct activates temporary edge cooldown so the next read skips edge.
  await admitBrowser(t);
  const runRead = (hangEdge) => {
    const seen = [];
    return fetchWithHubTransport(
      (u, init) => {
        const hop = classify(String(u));
        seen.push(hop);
        return hangEdge && hop === "edge" ? hangingFetch(init.signal) : Promise.resolve(Response.json({ via: hop }));
      },
      routes.read.url,
      { method: "GET", headers: { Authorization: `Bearer ${activeToken}` } },
      undefined,
      { readHopTimeoutMs: 25 },
    ).then(async (res) => ({ seen, body: await res.json() }));
  };
  assert.deepEqual(await runRead(true), { seen: ["edge", "direct"], body: { via: "direct" } });
  assert.deepEqual(await runRead(false), { seen: ["direct"], body: { via: "direct" } });

  // Active streaming body renews the per-hop inactivity timer instead of aborting healthy large responses;
  // stalling mid-stream after an initial chunk still aborts and fails over.
  const runOpenStream = (handler, readHopTimeoutMs, signal) =>
    fetchWithHubTransport(
      handler,
      "/api/xmatrix/channels/open",
      { method: "POST", headers: { Authorization: `Bearer ${activeToken}` }, body: "{}", signal },
      undefined,
      { readHopTimeoutMs },
    );
  const edgeStreamResponse = (body) =>
    new Response(body, {
      status: 200,
      headers: { "content-type": "application/json", "x-xmatrix-edge-hub-proxy": "1" },
    });

  await admitBrowser(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const startStream = (signal, webOnly = false) => {
    const targets = [];
    let stream;
    let cancelled = false;
    const result = runOpenStream(async (u) => {
      const hop = classify(String(u));
      targets.push(hop);
      if (webOnly && hop !== "web") throw new TypeError("offline");
      if (!webOnly && hop !== "edge") return Response.json({ recoveredFrom: hop });
      return edgeStreamResponse(new ReadableStream({
        start(controller) { stream = controller; },
        cancel() { cancelled = true; },
      }));
    }, 3500, signal);
    return {
      result, targets, cancelled: () => cancelled,
      async chunk(text) {
        await new Promise(setImmediate);
        t.mock.timers.tick(2000);
        stream.enqueue(new TextEncoder().encode(text));
        await new Promise(setImmediate);
      },
      close: () => stream.close(),
    };
  };
  for (const webOnly of [false, true]) {
    const active = startStream(undefined, webOnly);
    await active.chunk('{"ok":');
    await active.chunk('true}');
    active.close();
    assert.deepEqual(await (await active.result).json(), { ok: true });
    assert.deepEqual(active.targets, webOnly ? ["edge", "direct", "web"] : ["edge"]);
  }
  const caller = new AbortController();
  const stopped = startStream(caller.signal);
  await stopped.chunk("partial");
  caller.abort();
  await assert.rejects(stopped.result, { name: "AbortError" });
  assert.deepEqual(stopped.targets, ["edge"]);
  assert.ok(stopped.cancelled());

  // A browser may surface an interrupted body pipe as TypeError. Keep the
  // caller's reason even when that failure races the abort notification.
  const leaving = new AbortController();
  const broken = edgeStreamResponse(new ReadableStream());
  t.mock.method(broken.body, "pipeThrough", () => new ReadableStream({
    start(stream) {
      leaving.signal.addEventListener("abort", () => stream.error(new TypeError("Failed to fetch")));
    },
  }));
  const interrupted = runOpenStream(async () => broken, 3500, leaving.signal);
  await new Promise(setImmediate);
  leaving.abort(new DOMException("Navigated away", "AbortError"));
  await assert.rejects(interrupted, error => error === leaving.signal.reason);

  const stalledStream = startStream();
  await stalledStream.chunk("partial");
  await stalledStream.chunk(""); // An empty chunk cannot renew the timer.
  t.mock.timers.tick(1500);
  assert.deepEqual(await (await stalledStream.result).json(), { recoveredFrom: "direct" });
  assert.deepEqual(stalledStream.targets, ["edge", "direct"]);
  assert.ok(stalledStream.cancelled());
});

test("query-runtime bounds idle Flow layout, rotates queryMountKey, retries drops, and isolates aborts", async (t) => {
  const layoutClient = new QueryClient();
  const unbind = boundIdleFlowLayout(layoutClient.getQueryCache());
  t.after(() => {
    unbind();
    layoutClient.clear();
  });
  const visit = (id, opts = flowLayoutRetention) =>
    new QueryObserver(layoutClient, { ...opts, queryKey: [id], enabled: false, initialData: id }).subscribe(() => {});
  visit("ordinary", {})();
  visit("shared")();
  const leave = visit("shared", {});
  for (let id = 1; id <= 129; id += 1) visit(id)();
  assert.equal(layoutClient.getQueryData([1]), undefined);
  assert.equal(layoutClient.getQueryData(["ordinary"]), "ordinary");
  await layoutClient.invalidateQueries({ queryKey: ["shared"] });
  leave();
  assert.equal(layoutClient.getQueryData(["shared"]), undefined);

  let finishPrefetch;
  let prefetchSignal;
  const pf = layoutClient.prefetchQuery({
    ...flowLayoutRetention,
    queryKey: ["idle-trail"],
    queryFn: ({ signal }) => {
      prefetchSignal = signal;
      return new Promise((r) => {
        finishPrefetch = r;
      });
    },
  });
  await layoutClient.invalidateQueries({ queryKey: ["idle-trail"] });
  assert.equal(prefetchSignal.aborted, true);
  layoutClient.setQueryData(["idle-trail"], "new");
  finishPrefetch("old");
  await pf;
  assert.equal(layoutClient.getQueryData(["idle-trail"]), "new");

  // queryMountKey
  assert.equal(queryMountKey(undefined, undefined, null), 0);
  assert.equal(queryMountKey(0, null, "ada"), 0);
  assert.notEqual(queryMountKey(0, "ada", "grace"), 0);
  assert.notEqual(queryMountKey(0, "ada", null), 0);

  // Dropped JSON body retry, invalid JSON diagnostics, locked body, retry/transient/backoff
  for (const [reader, expected] of [
    [(signal) => xmatrixApiRequest({ url: "/spaces", signal }), { spaces: ["s1"] }],
    [async () => requireJson(await fetch("/spaces")), { spaces: ["s1"] }],
    [async () => requireField(await fetch("/spaces"), "spaces", "Spaces"), ["s1"]],
  ]) {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: shouldRetryXMatrixQuery, retryDelay: 0 } } });
    let calls = 0;
    const restore = patchGlobals({
      fetch: async () => {
        calls += 1;
        if (calls === 1) {
          return new Response(
            new ReadableStream({
              start(c) {
                c.enqueue(new TextEncoder().encode('{"spaces":'));
                c.error(new TypeError("Load failed"));
              },
            }),
          );
        }
        return Response.json({ spaces: ["s1"] });
      },
    });
    try {
      assert.deepEqual(await qc.fetchQuery({ queryKey: ["drop"], queryFn: ({ signal }) => reader(signal) }), expected);
      assert.equal(calls, 2);
    } finally {
      restore();
      qc.clear();
    }
  }

  const restoreBad = patchGlobals({
    fetch: async () => new Response("<html>secret-tok</html>", { headers: { "content-type": "text/html" } }),
  });
  try {
    await assert.rejects(xmatrixApiRequest({ url: "/t" }), (err) => {
      assert.ok(err instanceof SyntaxError);
      assert.equal(err.message, "Invalid JSON response (HTTP 200; nonempty; media=html)");
      assert.doesNotMatch(err.stack, /secret-tok/);
      return true;
    });
  } finally {
    restoreBad();
  }
  const locked = Response.json({ spaces: [] });
  locked.body.getReader();
  await assert.rejects(requireJson(locked), (e) => e instanceof TypeError && !(e instanceof XMatrixApiError));

  assert.equal(shouldRetryXMatrixQuery(0, new XMatrixApiError({ status: 408, message: "t" })), true);
  assert.equal(shouldRetryXMatrixQuery(2, new XMatrixApiError({ status: 408, message: "t" })), false);
  const paced = await errorFromResponse(
    new Response(JSON.stringify({ error: "x", retryable: true }), { status: 503, headers: { "retry-after": "4" } }),
  );
  assert.equal(isTransientFailure(paced), true);
  assert.equal(xmatrixRetryDelayMs(0, paced), 4_000);

  // untilCallerAborts + withAttemptTimeout + already-aborted isolation
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  t.after(() => qc.clear());
  let releaseShared;
  let sharedSig;
  const sharedOpts = {
    queryKey: ["shared"],
    queryFn: async ({ signal }) => {
      sharedSig = signal;
      await new Promise((r) => {
        releaseShared = r;
      });
      return "ok";
    },
  };
  const leaving = new AbortController();
  const left = untilCallerAborts(qc.fetchQuery(sharedOpts), leaving.signal);
  const right = untilCallerAborts(qc.fetchQuery(sharedOpts), new AbortController().signal);
  leaving.abort();
  await assert.rejects(left, { name: "AbortError" });
  releaseShared();
  assert.equal(await right, "ok");
  assert.equal(sharedSig.aborted, false);

  let timeoutErr;
  try {
    await qc.fetchQuery({
      queryKey: ["to"],
      retry: (n, err) => n < 1 && isTransientFailure(err),
      queryFn: ({ signal }) =>
        withAttemptTimeout(15, signal, (sig) => new Promise((_r, rej) => {
          const keep = setTimeout(() => {}, 5_000);
          sig.addEventListener("abort", () => {
            clearTimeout(keep);
            rej(sig.reason);
          }, { once: true });
        })),
    });
  } catch (err) {
    timeoutErr = err;
  }
  assert.equal(timeoutErr.status, 504);
  assert.equal(
    userErrorMessage(timeoutErr, "Couldn't load earlier messages"),
    "Couldn't load earlier messages. xMatrix took too long to answer. Try again.",
  );

  const sub = spawnSync(
    process.execPath,
    [
      "-e",
      String.raw`
        const assert = require("node:assert/strict");
        const { setImmediate } = require("node:timers/promises");
        const { QueryClient } = require("@tanstack/react-query");
        require("../../components/dashboard/typescript-require.cjs").installTypeScriptRequire();
        const { untilCallerAborts } = require("./caller-abort.ts");
        const unhandled = [];
        process.on("unhandledRejection", (e) => unhandled.push(e));
        (async () => {
          const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
          const ctrl = new AbortController();
          ctrl.abort();
          let fail;
          const opts = { queryKey: ["k"], queryFn: () => new Promise((_, rej) => { fail = rej; }) };
          const a = untilCallerAborts(client.fetchQuery(opts), ctrl.signal);
          const b = client.fetchQuery(opts);
          await assert.rejects(a);
          const chk = assert.rejects(b, /boom/);
          fail(new Error("boom"));
          await chk;
          await setImmediate();
          assert.deepEqual(unhandled, []);
          client.clear();
        })().catch((e) => { console.error(e); process.exitCode = 1; });
      `,
    ],
    { cwd: __dirname, encoding: "utf8", timeout: 10_000 },
  );
  assert.equal(sub.status, 0, sub.stderr || sub.error?.message);
});

test("fetchWithHubTransport admits compatibility once and retries a cold 426 proxy read without bypassing true upgrade walls", async (t) => {
  // 1. Fresh/expired-cookie browser hits 426 on /api/xmatrix/spaces, runs single-flight admission, then retries once.
  setupBrowser(t);
  const unregister = registerAppCompatibilityEnsurer(ensureAppCompatibilityAdmitted);
  t.after(unregister);
  let cookieSet = false;
  const reqs = serveFetch(t, (url) => {
    if (url === "/api/client-compatibility") {
      cookieSet = true;
      return Response.json(evaluateClientCompatibility(IDENTITY));
    }
    if (!cookieSet) {
      return Response.json({ compatible: false, code: "client_upgrade_required" }, { status: 426 });
    }
    return Response.json({ spaces: [{ id: "sp-1" }] });
  });
  const ok = await xmatrixApiRequest({ url: "/api/xmatrix/spaces", token: "token-1" });
  assert.deepEqual(ok, { spaces: [{ id: "sp-1" }] });
  assert.deepEqual(reqs.map((r) => r.url), [
    "/api/xmatrix/spaces",
    "/api/client-compatibility",
    "/api/xmatrix/spaces",
  ]);

  // 2. Truly incompatible client returns 426 without retrying /api/xmatrix/spaces.
  setupBrowser(t);
  const unregisterBad = registerAppCompatibilityEnsurer(ensureAppCompatibilityAdmitted);
  t.after(unregisterBad);
  const badReqs = serveFetch(t, (url) => {
    if (url === "/api/client-compatibility") {
      return Response.json(
        evaluateClientCompatibility({ component: "app", version: "0.0.1", protocolVersion: 1 }),
        { status: 426 },
      );
    }
    return Response.json({ compatible: false, code: "client_upgrade_required" }, { status: 426 });
  });
  await assert.rejects(
    xmatrixApiRequest({ url: "/api/xmatrix/spaces", token: "token-1" }),
    (err) => err.status === 426 && err.code === "client_upgrade_required",
  );
  assert.deepEqual(badReqs.map((r) => r.url), [
    "/api/xmatrix/spaces",
    "/api/client-compatibility",
  ]);
});
