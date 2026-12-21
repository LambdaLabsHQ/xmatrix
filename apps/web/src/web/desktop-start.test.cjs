const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const esbuild = require("esbuild");
require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const webRoot = path.resolve(__dirname, "../..");

test("desktop-start inline <head> bundle stays compact without pulling protocol or api-client", async () => {
  const result = await esbuild.build({
    entryPoints: [path.join(webRoot, "src/web/desktop-start.ts")],
    bundle: true,
    format: "iife",
    target: "es2022",
    minify: true,
    write: false,
    tsconfig: path.join(webRoot, "tsconfig.json"),
    define: {
      "process.env.NEXT_PUBLIC_AUTH_BASE_URL": JSON.stringify("https://auth.xmatrix.page"),
      "process.env.NEXT_PUBLIC_APP_URL": JSON.stringify("https://beta.xmatrix.page"),
      "process.env.NEXT_PUBLIC_SITE_URL": JSON.stringify("https://xmatrix.page"),
      "process.env": "{}",
    },
  });
  const text = result.outputFiles[0].text;
  assert.ok(
    Buffer.byteLength(text, "utf8") <= 4_500,
    `expected inline <head> bootstrap <= 4,500 B, got ${Buffer.byteLength(text, "utf8")} B`,
  );
  assert.equal(text.includes("api-client"), false);
});

async function bootstrap(t, stalled) {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevFetch = globalThis.fetch;
  const prevLocalStorage = globalThis.localStorage;
  const prevAuthUrl = process.env.NEXT_PUBLIC_AUTH_BASE_URL;
  const prevAppUrl = process.env.NEXT_PUBLIC_APP_URL;
  const prevSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const prevMockToken = process.env.NEXT_PUBLIC_XMATRIX_MOCK_AUTH_TOKEN;

  process.env.NEXT_PUBLIC_AUTH_BASE_URL = "https://auth.xmatrix.page";
  process.env.NEXT_PUBLIC_APP_URL = "https://beta.xmatrix.page";
  process.env.NEXT_PUBLIC_SITE_URL = "https://xmatrix.page";
  delete process.env.NEXT_PUBLIC_XMATRIX_MOCK_AUTH_TOKEN;

  const storage = new Map([["xmatrix:working-space:user-42", "space-acme"]]);
  const localStorageMock = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => { storage.set(k, String(v)); },
    removeItem: (k) => { storage.delete(k); },
    key: (i) => [...storage.keys()][i] ?? null,
    get length() { return storage.size; },
  };

  const calls = [];
  const started = Promise.withResolvers();
  const channelId = "11111111-2222-4333-8444-555555555555";
  const fetchMock = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    calls.push({ url, method: (init.method || "GET").toUpperCase(), headers: init.headers, body: init.body });
    if (url === "https://beta.xmatrix.page/api/xmatrix/browser-auth/get-session") {
      return new Response(
        JSON.stringify({
          user: { id: "user-42", email: "alex@example.test", name: "Alex" },
          session: { token: "sess-1", expiresAt: new Date(Date.now() + 3600_000).toISOString() },
        }),
        {
          status: 200,
          headers: {
            "content-type": "application/json",
            "set-auth-jwt": "jwt-browser-42",
          },
        },
      );
    }
    if (calls.length === 3) started.resolve();
    if (stalled && calls.length <= 3) return stalled(url, init.signal);
    if (url.startsWith("/api/xmatrix/channels/page?")) {
      return new Response(
        JSON.stringify({
          protocolVersion: 1,
          catalogRevision: 7,
          rows: [],
          nextCursor: null,
          counts: { active: 0, unread: 0, mentions: 0 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (url === "/api/xmatrix/channels/open") {
      return new Response(
        JSON.stringify({
          history: {
            messages: [
              {
                messageId: "msg-1",
                channelId,
                sequence: 10,
                from: { kind: "user", label: "Alex", userId: "user-42", email: "alex@example.test" },
                body: "hello from head prefetch",
                sentAt: "2026-12-18T19:43:00.000Z",
              },
            ],
            hasMore: false,
            historyHeadSequence: 10,
            contentAuthority: { protocolVersion: 1, contentRevision: 55 },
          },
          openBundle: {
            channelId,
            spaceId: "space-acme",
            linkedPages: [],
            memoryCursorTrail: [],
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  };

  const loc = new URL(
    `https://beta.xmatrix.page/app/acme-workspace/channels/team--general--${channelId}`,
  );
  globalThis.localStorage = localStorageMock;
  globalThis.fetch = fetchMock;
  globalThis.document = {
    visibilityState: "visible",
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  };
  globalThis.window = {
    location: loc,
    top: null,
    parent: null,
    localStorage: localStorageMock,
    fetch: fetchMock,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    setTimeout: () => 0,
    clearTimeout: () => undefined,
  };
  globalThis.window.top = globalThis.window;
  globalThis.window.parent = globalThis.window;

  t.after(() => {
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    globalThis.fetch = prevFetch;
    globalThis.localStorage = prevLocalStorage;
    if (prevAuthUrl === undefined) delete process.env.NEXT_PUBLIC_AUTH_BASE_URL;
    else process.env.NEXT_PUBLIC_AUTH_BASE_URL = prevAuthUrl;
    if (prevAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = prevAppUrl;
    if (prevSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = prevSiteUrl;
    if (prevMockToken === undefined) delete process.env.NEXT_PUBLIC_XMATRIX_MOCK_AUTH_TOKEN;
    else process.env.NEXT_PUBLIC_XMATRIX_MOCK_AUTH_TOKEN = prevMockToken;
  });

  delete require.cache[require.resolve("../lib/site-url.ts")];
  delete require.cache[require.resolve("../lib/auth-base-url.ts")];
  delete require.cache[require.resolve("../lib/auth-client.ts")];
  delete require.cache[require.resolve("./desktop-start.ts")];
  require("./desktop-start.ts");

  // Allow Response.clone().json() stream reader to settle and dispatch catalog + /open.
  await started.promise;

  assert.equal(calls.length, 3, `expected get-session + catalog + /open in <head>, got ${JSON.stringify(calls)}`);
  assert.equal(calls[0].url, "https://beta.xmatrix.page/api/xmatrix/browser-auth/get-session");
  assert.match(calls[1].url, /^\/api\/xmatrix\/channels\/page\?spaceId=space-acme&view=flat&filter=all&includeCounts=false$/u);
  assert.equal(calls[2].url, "/api/xmatrix/channels/open");
  assert.deepEqual(JSON.parse(calls[2].body), {
    channelId,
    historyLimit: 40,
    order: "position",
    includeOpenBundle: true,
  });

  return { calls, channelId };
}

test("browser Web <head> bootstrap cascades get-session -> catalog + deep-linked /open and hands off once to React", async (t) => {
  const { calls, channelId } = await bootstrap(t);
  // React mounts later: takeResolvedPrestartedBrowserSession() must synchronously consume
  // the already-settled <head> get-session on Frame 0 with 0 extra fetches or StartupShell bounce.
  const { takeResolvedPrestartedBrowserSession, loadBetterAuthSession } = require("../lib/auth-client.ts");
  const syncAuthResult = takeResolvedPrestartedBrowserSession();
  assert.equal(syncAuthResult?.user?.id, "user-42");
  assert.equal(syncAuthResult?.session?.access_token, "jwt-browser-42");
  assert.equal("__xmatrixBrowserSessionRead" in globalThis.window, false);
  assert.equal(calls.length, 3, "takeResolvedPrestartedBrowserSession must reuse <head> get-session synchronously");
  assert.equal(typeof loadBetterAuthSession, "function");

  // fetchChannelHistory() must consume the prestarted /channels/open response with 0 extra fetches.
  const { fetchChannelHistory } = require("../components/dashboard/workspace-admin-views.tsx");
  const openPage = await fetchChannelHistory("jwt-browser-42", channelId, {
    limit: 40,
    includeOpenBundle: true,
  });
  assert.equal(openPage.messages.length, 1);
  assert.equal(openPage.messages[0].body, "hello from head prefetch");
  assert.equal(openPage.contentRevision, 55);
  assert.equal(openPage.openBundle?.spaceId, "space-acme");
  assert.equal("__xmatrixStartupChannelOpenRead" in globalThis.window, false);
  assert.equal(calls.length, 3, "fetchChannelHistory must reuse <head> /channels/open without a second fetch");
});

function mountWorkspace(channelId, signal) {
  const { fetchChannelHistory } = require("../components/dashboard/workspace-admin-views.tsx");
  const { fetchChannelCatalogPage, normalizeChannelCatalogQuery } = require("../components/dashboard/channel-catalog-query.ts");
  return [
    fetchChannelCatalogPage({ spaceId: "space-acme", token: "jwt-browser-42",
      query: normalizeChannelCatalogQuery({ view: "flat" }), signal }),
    fetchChannelHistory("jwt-browser-42", channelId, { limit: 40, includeOpenBundle: true, signal }),
  ];
}

for (const stop of ["timeout", "cancel"]) {
  test(`claimed startup reads stalled before headers and mid-body honor ${stop}`, async (t) => {
    const deadlines = [];
    t.mock.method(AbortSignal, "timeout", ms => {
      const controller = new AbortController();
      deadlines.push({ ms, controller });
      return controller.signal;
    });
    const aborts = [];
    const { calls, channelId } = await bootstrap(t, (url, signal) => {
      const blocked = reject => signal.addEventListener("abort", () => {
        aborts.push(url);
        reject(signal.reason);
      }, { once: true });
      if (url.endsWith("/open")) return new Response(new ReadableStream({
        start(body) { blocked(error => body.error(error)); },
      }));
      return new Promise((_, reject) => blocked(reject));
    });
    const caller = new AbortController();
    const outcomes = Promise.allSettled(mountWorkspace(channelId, caller.signal));
    if (stop === "cancel") caller.abort();
    else for (const deadline of deadlines) {
      if (deadline.ms <= 3500) deadline.controller.abort(new DOMException("stalled", "TimeoutError"));
    }
    await new Promise(setImmediate);
    assert.equal(aborts.length, 2, "both workspace reads must release their stalled connection");
    const result = await outcomes;
    if (stop === "cancel") {
      assert.deepEqual(result.map(r => r.reason?.name), ["AbortError", "AbortError"]);
      assert.equal(calls.length, 3);
    } else {
      assert.equal(result[0].value?.catalogRevision, 7);
      assert.equal(result[1].value?.contentRevision, 55);
      assert.equal(calls.length, 5);
    }
  });
}
