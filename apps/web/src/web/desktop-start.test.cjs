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

test("browser Web <head> bootstrap cascades get-session -> catalog + deep-linked /open and hands off once to React", async (t) => {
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

  const storage = new Map([["xmatrix:working-space:user-42", "space-lambda"]]);
  const localStorageMock = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => { storage.set(k, String(v)); },
    removeItem: (k) => { storage.delete(k); },
    key: (i) => [...storage.keys()][i] ?? null,
    get length() { return storage.size; },
  };

  const calls = [];
  const channelId = "85cfcf5b-312f-94b1-60b1-f9c5cb923a71";
  const fetchMock = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    calls.push({ url, method: (init.method || "GET").toUpperCase(), headers: init.headers, body: init.body });
    if (url === "https://beta.xmatrix.page/api/xmatrix/browser-auth/get-session") {
      return new Response(
        JSON.stringify({
          user: { id: "user-42", email: "daniel@xmatrix.page", name: "Daniel" },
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
                from: { kind: "user", label: "Daniel", userId: "user-42", email: "daniel@xmatrix.page" },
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
            spaceId: "space-lambda",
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
    `https://beta.xmatrix.page/app/lambda-labs-s5xjaltgngp/channels/xmatrix--harness--${channelId}`,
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
  await new Promise((resolve) => setTimeout(resolve, 15));

  assert.equal(calls.length, 3, `expected get-session + catalog + /open in <head>, got ${JSON.stringify(calls)}`);
  assert.equal(calls[0].url, "https://beta.xmatrix.page/api/xmatrix/browser-auth/get-session");
  assert.match(calls[1].url, /^\/api\/xmatrix\/channels\/page\?spaceId=space-lambda&view=flat&filter=all&includeCounts=false$/u);
  assert.equal(calls[2].url, "/api/xmatrix/channels/open");
  assert.deepEqual(JSON.parse(calls[2].body), {
    channelId,
    historyLimit: 40,
    order: "position",
    includeOpenBundle: true,
  });

  // React mounts later: loadBetterAuthSession() must consume the prestarted session with 0 extra fetches.
  const { loadBetterAuthSession } = require("../lib/auth-client.ts");
  const authResult = await loadBetterAuthSession();
  assert.equal(authResult.user?.id, "user-42");
  assert.equal(authResult.session?.access_token, "jwt-browser-42");
  assert.equal("__xmatrixBrowserSessionRead" in globalThis.window, false);
  assert.equal(calls.length, 3, "loadBetterAuthSession must reuse <head> get-session without a second fetch");

  // fetchChannelHistory() must consume the prestarted /channels/open response with 0 extra fetches.
  const { fetchChannelHistory } = require("../components/dashboard/workspace-admin-views.tsx");
  const openPage = await fetchChannelHistory("jwt-browser-42", channelId, {
    limit: 40,
    includeOpenBundle: true,
  });
  assert.equal(openPage.messages.length, 1);
  assert.equal(openPage.messages[0].body, "hello from head prefetch");
  assert.equal(openPage.contentRevision, 55);
  assert.equal(openPage.openBundle?.spaceId, "space-lambda");
  assert.equal("__xmatrixStartupChannelOpenRead" in globalThis.window, false);
  assert.equal(calls.length, 3, "fetchChannelHistory must reuse <head> /channels/open without a second fetch");
});
