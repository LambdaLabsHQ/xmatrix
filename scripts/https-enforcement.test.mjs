import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile, mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { verifyHttpsRedirect } from "./https-postdeploy-smoke.mjs";
import { loadProfile, renderComponent, resolveProfile } from "./deploy-config.mjs";

const source = await readFile(new URL("../packages/hub/src/https-redirect.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { redirectInsecureRequest } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

test("Hub rejects insecure processing before auth, including spoofed forwarding and upgrades", () => {
  for (const method of ["GET", "HEAD", "POST", "OPTIONS"]) {
    const request = new Request("http://xmatrix-hub.xmatrix.sh/api/auth/a%2Fb?q=x%2Fy&n=1", {
      method, headers: { "x-forwarded-proto": "https", upgrade: "websocket" },
    });
    const response = redirectInsecureRequest(request);
    assert.equal(response.status, 308);
    assert.equal(response.headers.get("location"), "https://xmatrix-hub.xmatrix.sh/api/auth/a%2Fb?q=x%2Fy&n=1");
  }
  for (const url of ["https://xmatrix-hub.xmatrix.sh/", "http://localhost:8787/", "http://127.0.0.1:8787/", "http://[::1]:8787/", "http://placeholder/api/x?y=1"]) {
    assert.equal(redirectInsecureRequest(new Request(url)), null);
  }
});

/** The Web's worker.mjs, with the modules it imports, over a stub OpenNext handler in a temporary directory. */
async function webWorkerFixture(prefix, openNextSource) {
  const dir = await mkdtemp(`${tmpdir()}/${prefix}`);
  await mkdir(`${dir}/.open-next`);
  await writeFile(`${dir}/.open-next/worker.js`, openNextSource);
  await writeFile(`${dir}/package.json`, '{"type":"module"}');
  const workerModules = [
    "worker.mjs",
    "site-host.mjs",
    "release-download.mjs",
    "public-share-cache.mjs",
    "edge-hub-proxy.mjs",
  ];
  for (const file of workerModules) {
    await writeFile(`${dir}/${file}`, await readFile(new URL(`../apps/web/${file}`, import.meta.url)));
  }
  return dir;
}

test("Web redirects before assets or OpenNext and preserves secure routing", async () => {
  const dir = await webWorkerFixture("xmatrix-https-",
    'export const sentinel = 1; export default { fetch: () => new Response("app") };');
  try {
    const { default: worker, sentinel } = await import(pathToFileURL(`${dir}/worker.mjs`));
    assert.equal(sentinel, 1);
    for (const path of ["/", "/favicon.ico", "/_next/static/a.js", "/api/auth?q=a%2Fb"]) {
      for (const method of ["GET", "HEAD", "POST", "OPTIONS"]) {
        const response = await worker.fetch(new Request(`http://xmatrix.sh${path}`, { method, headers: { "x-forwarded-proto": "https" } }), {}, {});
        assert.equal(response.status, 308);
        assert.equal(response.headers.get("location"), `https://xmatrix.sh${path}`);
      }
    }
    for (const method of ["GET", "HEAD"]) {
      for (const [path, status, immutable] of [
        ["/_next/static/chunks/main-app-0123456789abcdef.js", 200, true],
        ["/_next/static/chunks/app/workspace/page-0123456789abcdef.js", 304, true],
        ["/_next/static/css/0123456789abcdef.css", 200, true],
        ["/_next/static/chunks/main-app-0123456789abcdef.js", 500, false],
        ["/_next/static/chunks/main-app-0123456789abcdef.js", 302, false],
        ["/_next/static/chunks/main-app.js", 200, false],
        ["/_next/static/development/_buildManifest.js", 200, false],
        ["/app", 200, false],
        ["/api/auth/token", 200, false],
        ["/api/version", 200, false],
        ["/public-0123456789abcdef.js", 200, false],
      ]) {
        const original = new Response(status === 304 ? null : "asset", {
          status, headers: { "cache-control": "public, max-age=0, must-revalidate", etag: '"asset-hash"' },
        });
        const response = await worker.fetch(new Request(`https://xmatrix.sh${path}`, { method }), {
          ASSETS: { fetch: async () => original },
        }, {});
        assert.equal(response.status, status);
        assert.equal(response.headers.get("etag"), '"asset-hash"');
        assert.equal(response.headers.get("cache-control"), immutable
          ? "public, max-age=31536000, immutable" : "public, max-age=0, must-revalidate", path);
        if (status !== 304) assert.equal(await response.text(), "asset");
      }
    }
    const env = { ASSETS: { fetch: async (r) => new Response("asset", { status: r.url.endsWith(".ico") ? 200 : 404 }) } };
    assert.equal(await (await worker.fetch(new Request("https://xmatrix.sh/favicon.ico"), env, {})).text(), "asset");
    assert.equal(await (await worker.fetch(new Request("https://xmatrix.sh/app"), env, {})).text(), "app");
    assert.equal(await (await worker.fetch(new Request("http://localhost:3001/app"), env, {})).text(), "app");
    assert.equal(await (await worker.fetch(new Request("http://placeholder/app"), env, {})).text(), "app");
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("Web sends anything but the site at the site origin to the app origin, after the TLS guard and before assets", async () => {
  const dir = await webWorkerFixture("xmatrix-site-", 'export default { fetch: () => new Response("app") };');
  try {
    const { default: worker } = await import(pathToFileURL(`${dir}/worker.mjs`));
    const assets = { fetch: async () => new Response("asset") };
    const env = { ASSETS: assets, XMATRIX_SITE_ORIGIN: "https://xmatrix.page", XMATRIX_APP_ORIGIN: "https://xmatrix.sh" };
    const insecure = await worker.fetch(new Request("http://xmatrix.page/app"), env, {});
    assert.equal(insecure.status, 308);
    assert.equal(insecure.headers.get("location"), "https://xmatrix.page/app");
    const app = await worker.fetch(new Request("https://xmatrix.page/app/space?x=1"), env, {});
    assert.equal(app.status, 302);
    assert.equal(app.headers.get("location"), "https://xmatrix.sh/app/space?x=1");
    assert.equal(await (await worker.fetch(new Request("https://xmatrix.page/docs/setup"), env, {})).text(), "asset");
    assert.equal(await (await worker.fetch(new Request("https://xmatrix.sh/app"), env, {})).text(), "asset");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("Web serves /api/web-build and injects runtime release meta tags from Worker env vars", async () => {
  const dir = await webWorkerFixture("xmatrix-release-meta-", `
    let calls = 0;
    export default {
      fetch: () => {
        calls += 1;
        return new Response("<!doctype html><html><head><title>x</title></head><body>ok-" + calls + "</body></html>", {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "s-maxage=31536000",
            etag: '"shell-v1"',
            "x-nextjs-prerender": "1",
          },
        });
      },
    };
  `);
  try {
    const { default: worker } = await import(pathToFileURL(`${dir}/worker.mjs`));
    const sha = "0123456789abcdef0123456789abcdef01234567";
    const env = {
      ASSETS: { fetch: async () => new Response("missing", { status: 404 }) },
      XMATRIX_WEB_BUILD_ID: sha,
      XMATRIX_SENTRY_RELEASE: "xmatrix-v4.16.1-beta.386",
    };
    const apiRes = await worker.fetch(new Request("https://beta.xmatrix.sh/api/web-build"), env, {});
    assert.equal(apiRes.status, 200);
    assert.deepEqual(await apiRes.json(), { buildId: sha });
    assert.match(apiRes.headers.get("cache-control") ?? "", /no-store/u);

    const htmlRes = await worker.fetch(new Request("https://beta.xmatrix.sh/app"), env, {});
    const html = await htmlRes.text();
    assert.match(html, new RegExp(`<meta name="xmatrix-build-id" content="${sha}"/>`, "u"));
    assert.match(html, /<meta name="xmatrix-release" content="xmatrix-v4\.16\.1-beta\.386"\/>/u);
    assert.equal(htmlRes.headers.get("etag"), `"shell-v1-${sha.slice(0, 12)}"`);

    const cached = await worker.fetch(new Request("https://beta.xmatrix.sh/app", {
      headers: { "if-none-match": `"shell-v1-${sha.slice(0, 12)}"` },
    }), env, {});
    assert.equal(cached.status, 304);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("Web caches settled prerendered /app shell HTML in isolate memory and answers matching ETag with 304", async () => {
  const dir = await webWorkerFixture("xmatrix-shell-fastpath-", `
    let calls = 0;
    export default {
      fetch: () => {
        calls += 1;
        return new Response("<!doctype html><html><body>shell-" + calls + "</body></html>", {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "s-maxage=31536000, stale-while-revalidate=2592000",
            etag: '"shell-v1"',
            "x-nextjs-prerender": "1",
          },
        });
      },
    };
  `);
  try {
    const { default: worker } = await import(pathToFileURL(`${dir}/worker.mjs`));
    const env = { ASSETS: { fetch: async () => new Response(null, { status: 404 }) } };
    const first = await worker.fetch(new Request("https://xmatrix.sh/app"), env, {});
    assert.equal(first.status, 200);
    assert.equal(first.headers.get("cache-control"), "public, max-age=0, must-revalidate");
    assert.equal(await first.text(), "<!doctype html><html><body>shell-1</body></html>");

    // Second canonical /app* route reuses the settled shell without re-entering OpenNext.
    const second = await worker.fetch(new Request("https://xmatrix.sh/app/acme/channels/general--1"), env, {});
    assert.equal(second.status, 200);
    assert.equal(await second.text(), "<!doctype html><html><body>shell-1</body></html>");

    // Matching If-None-Match returns 304 Not Modified with empty body.
    const notModified = await worker.fetch(new Request("https://xmatrix.sh/app", {
      headers: { "if-none-match": '"shell-v1"' },
    }), env, {});
    assert.equal(notModified.status, 304);
    assert.equal(await notModified.text(), "");

    // RSC flight requests bypass the HTML fast-path and still reach OpenNext.
    const rsc = await worker.fetch(new Request("https://xmatrix.sh/app", {
      headers: { rsc: "1" },
    }), env, {});
    assert.equal(rsc.status, 200);
    assert.equal(await rsc.text(), "<!doctype html><html><body>shell-2</body></html>");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("Web makes every cache revalidate prerendered pages", async () => {
  const dir = await webWorkerFixture("xmatrix-prerendered-", `export default { fetch: (request) => {
      const path = new URL(request.url).pathname;
      const cacheControl = path === "/app" ? "s-maxage=31536000, stale-while-revalidate=2592000"
        : path === "/" ? "s-maxage=31536000" : "private, no-cache, no-store, max-age=0, must-revalidate";
      return new Response("page:" + path, { headers: { "cache-control": cacheControl, etag: "page-hash", "x-opennext-cache": "HIT" } });
    } };`);
  try {
    const { default: worker } = await import(pathToFileURL(`${dir}/worker.mjs`));
    for (const [path, cacheControl] of [
      ["/app", "public, max-age=0, must-revalidate"],
      ["/", "public, max-age=0, must-revalidate"],
      ["/app/space/channels/general--1", "private, no-cache, no-store, max-age=0, must-revalidate"],
    ]) {
      const response = await worker.fetch(new Request(`https://xmatrix.sh${path}`, { headers: { rsc: "1" } }), {
        ASSETS: { fetch: async () => new Response(null, { status: 404 }) },
      }, {});
      assert.equal(response.headers.get("cache-control"), cacheControl, path);
      assert.equal(response.headers.get("etag"), "page-hash");
      assert.equal(await response.text(), `page:${path}`);
    }
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("Web pipes fixed-length download streams through FixedLengthStream so workerd keeps Content-Length", async () => {
  const dir = await webWorkerFixture("xmatrix-fixed-length-", `export default { fetch: (request) => {
      const path = new URL(request.url).pathname;
      const stream = (text) => new ReadableStream({
        start(c) { if (text) c.enqueue(new TextEncoder().encode(text)); c.close(); },
      });
      if (path === "/download") {
        const ranged = request.headers.get("range") === "bytes=0-3";
        const body = request.method === "HEAD" ? "" : ranged ? "abcd" : "abcdefghij";
        return new Response(stream(body), {
          status: ranged ? 206 : 200,
          headers: {
            "content-type": "application/x-apple-diskimage",
            "content-length": ranged ? "4" : "10",
            ...(ranged ? { "content-range": "bytes 0-3/10" } : {}),
            "content-disposition": 'attachment; filename="xMatrix.dmg"',
          },
        });
      }
      if (path === "/compressed") {
        return new Response(stream("abcdefghij"), {
          status: 200,
          headers: { "content-encoding": "gzip", "content-length": "5", "content-disposition": 'attachment; filename="a.gz"' },
        });
      }
      if (path === "/api-json") {
        return new Response(stream('{"ok":true}'), {
          status: 200,
          headers: { "content-type": "application/json", "content-length": "11" },
        });
      }
      if (path === "/slow-download") {
        const stalled = new ReadableStream({ start() {} });
        return new Response(stalled, {
          status: 200,
          headers: {
            "content-type": "application/octet-stream",
            "content-length": "100",
            "content-disposition": 'attachment; filename="slow.bin"',
          },
        });
      }
      return new Response(stream("chunked"), { status: 200 });
    } };`);
  const previousFixedLength = globalThis.FixedLengthStream;
  const wrappedLengths = [];
  class StubFixedLengthStream extends TransformStream {
    constructor(expected) {
      let seen = 0;
      super({
        transform(chunk, controller) {
          seen += chunk.byteLength;
          controller.enqueue(chunk);
        },
        flush() {
          if (seen !== expected) throw new Error(`expected ${expected} bytes, got ${seen}`);
        },
      });
      wrappedLengths.push(expected);
    }
  }
  globalThis.FixedLengthStream = StubFixedLengthStream;
  try {
    const { default: worker } = await import(pathToFileURL(`${dir}/worker.mjs`));
    const env = { ASSETS: { fetch: async () => new Response(null, { status: 404 }) } };
    const pending = [];
    const ctx = { waitUntil: (promise) => pending.push(promise) };

    const full = await worker.fetch(new Request("https://xmatrix.sh/download"), env, ctx);
    assert.equal(full.status, 200);
    assert.equal(full.headers.get("content-length"), "10");
    assert.equal(full.headers.get("content-disposition"), 'attachment; filename="xMatrix.dmg"');
    assert.equal(await full.text(), "abcdefghij");

    const partial = await worker.fetch(new Request("https://xmatrix.sh/download", { headers: { range: "bytes=0-3" } }), env, ctx);
    assert.equal(partial.status, 206);
    assert.equal(partial.headers.get("content-length"), "4");
    assert.equal(partial.headers.get("content-range"), "bytes 0-3/10");
    assert.equal(await partial.text(), "abcd");

    const head = await worker.fetch(new Request("https://xmatrix.sh/download", { method: "HEAD" }), env, ctx);
    assert.equal(head.status, 200);
    assert.equal(head.headers.get("content-length"), "10");

    const compressed = await worker.fetch(new Request("https://xmatrix.sh/compressed"), env, ctx);
    assert.equal(await compressed.text(), "abcdefghij");

    const apiJson = await worker.fetch(new Request("https://xmatrix.sh/api-json"), env, ctx);
    assert.equal(await apiJson.text(), '{"ok":true}');

    const abortController = new AbortController();
    const abortedDownload = await worker.fetch(
      new Request("https://xmatrix.sh/slow-download", { signal: abortController.signal }),
      env,
      ctx,
    );
    abortController.abort();
    void abortedDownload.body?.cancel().catch(() => {});

    const chunked = await worker.fetch(new Request("https://xmatrix.sh/chunked"), env, ctx);
    assert.equal(await chunked.text(), "chunked");

    await Promise.all(pending);
    assert.deepEqual(wrappedLengths, [10, 4, 100]);
    assert.equal(pending.length, 3);
  } finally {
    if (previousFixedLength === undefined) delete globalThis.FixedLengthStream;
    else globalThis.FixedLengthStream = previousFixedLength;
    await rm(dir, { recursive: true, force: true });
  }
});

test("Web serves R2 release downloads directly from worker with SHA-256 edge caching and falls back to OpenNext for manifests", async () => {
  const dir = await webWorkerFixture("xmatrix-r2-edge-cache-", `export default { fetch: (request) => {
      const path = new URL(request.url).pathname;
      return new Response("opennext:" + path, { status: 200 });
    } };`);
  const previousCaches = globalThis.caches;
  const stored = new Map();
  const fakeEdgeCache = {
    async match(req) {
      const entry = stored.get(req.url);
      if (!entry) return undefined;
      const range = req.headers.get("range");
      if (range) {
        const match = /^bytes=(\d+)-(\d+)$/u.exec(range);
        if (!match) return undefined;
        const start = Number(match[1]);
        const end = Number(match[2]);
        const slice = entry.bytes.subarray(start, end + 1);
        const headers = new Headers(entry.headers);
        headers.set("content-length", String(slice.byteLength));
        headers.set("content-range", `bytes ${start}-${end}/${entry.bytes.byteLength}`);
        headers.set("cf-cache-status", "HIT");
        return new Response(slice, { status: 206, headers });
      }
      const headers = new Headers(entry.headers);
      headers.set("cf-cache-status", "HIT");
      return new Response(entry.bytes, { status: 200, headers });
    },
    async put(req, res) {
      const bytes = new Uint8Array(await res.arrayBuffer());
      stored.set(req.url, { bytes, headers: new Headers(res.headers) });
    },
  };
  globalThis.caches = { default: fakeEdgeCache };
  try {
    const { default: worker } = await import(pathToFileURL(`${dir}/worker.mjs`));
    const payload = new TextEncoder().encode("0123456789");
    const sha256 = "a".repeat(64);
    const key = "releases/desktop-v4.9.1/xMatrix-4.9.1-arm64.dmg";
    const pointer = JSON.stringify({
      schemaVersion: 1,
      component: "desktop",
      channel: "stable",
      releaseTag: "desktop-v4.9.1",
      prefix: "releases/desktop-v4.9.1",
      files: [{ name: "xMatrix-4.9.1-arm64.dmg", key, size: payload.byteLength, contentType: "application/x-apple-diskimage", sha256 }],
    });
    let r2BinaryGets = 0;
    const env = {
      ASSETS: { fetch: async () => new Response(null, { status: 404 }) },
      RELEASE_ASSETS: {
        async get(objectKey, options) {
          if (objectKey === "channels/desktop/stable.json") {
            return { body: new Response(pointer).body, size: pointer.length, httpEtag: '"ptr"', writeHttpMetadata() {} };
          }
          if (objectKey !== key) return null;
          r2BinaryGets += 1;
          const bytes = options?.range
            ? payload.subarray(options.range.offset, options.range.offset + options.range.length)
            : payload;
          return {
            body: new Response(bytes).body,
            size: payload.byteLength,
            httpEtag: '"dmg-etag"',
            writeHttpMetadata(headers) { headers.set("content-type", "application/x-apple-diskimage"); },
          };
        },
      },
    };
    const pending = [];
    const ctx = { waitUntil: (promise) => pending.push(promise) };

    // 1. Mutable alias misses edge cache, streams directly from R2, and warms edge cache by sha256.
    const first = await worker.fetch(new Request("https://xmatrix.sh/api/desktop/releases/stable/latest-arm64.dmg"), env, ctx);
    assert.equal(first.status, 200);
    assert.equal(first.headers.get("content-length"), "10");
    assert.equal(first.headers.get("cache-control"), "no-store");
    assert.equal(first.headers.get("content-disposition"), 'attachment; filename="xMatrix-4.9.1-arm64.dmg"');
    assert.equal(await first.text(), "0123456789");
    await Promise.all(pending);
    assert.equal(r2BinaryGets, 2); // 1 for client stream + 1 independent read to warm cache without tee()
    const cachedKey = `https://xmatrix.sh/__release-cache/${sha256}/xMatrix-4.9.1-arm64.dmg`;
    assert.equal(stored.get(cachedKey)?.headers.get("cache-control"), "public, max-age=31536000, immutable");

    // 2. Versioned URL hits the same sha256 edge cache entry with 0 extra R2 binary reads and immutable client cache.
    const second = await worker.fetch(new Request("https://xmatrix.sh/api/desktop/releases/stable/xMatrix-4.9.1-arm64.dmg"), env, ctx);
    assert.equal(second.status, 200);
    assert.equal(second.headers.get("cf-cache-status"), "HIT");
    assert.equal(second.headers.get("content-length"), "10");
    assert.equal(second.headers.get("cache-control"), "public, max-age=31536000, immutable");
    assert.equal(await second.text(), "0123456789");
    assert.equal(r2BinaryGets, 2);

    // 3. Range resume hits edge cache and returns 206 with exact Content-Length and Content-Range.
    const ranged = await worker.fetch(
      new Request("https://xmatrix.sh/api/desktop/releases/stable/latest-arm64.dmg", { headers: { range: "bytes=2-5" } }),
      env,
      ctx,
    );
    assert.equal(ranged.status, 206);
    assert.equal(ranged.headers.get("cf-cache-status"), "HIT");
    assert.equal(ranged.headers.get("content-length"), "4");
    assert.equal(ranged.headers.get("content-range"), "bytes 2-5/10");
    assert.equal(ranged.headers.get("cache-control"), "no-store");
    assert.equal(await ranged.text(), "2345");
    assert.equal(r2BinaryGets, 2);

    // 4. HEAD hits edge cache without reading R2 binary again; invalid Range returns 416.
    const head = await worker.fetch(new Request("https://xmatrix.sh/api/desktop/releases/stable/latest-arm64.dmg", { method: "HEAD" }), env, ctx);
    assert.equal(head.status, 200);
    assert.equal(head.headers.get("content-length"), "10");
    assert.equal(await head.text(), "");
    assert.equal(r2BinaryGets, 2);

    const badRange = await worker.fetch(
      new Request("https://xmatrix.sh/api/desktop/releases/stable/latest-arm64.dmg", { headers: { range: "bytes=999-" } }),
      env,
      ctx,
    );
    assert.equal(badRange.status, 416);
    assert.equal(badRange.headers.get("content-range"), "bytes */10");

    // 5. Manifest routes still fall through to OpenNext.
    const manifest = await worker.fetch(new Request("https://xmatrix.sh/api/desktop/releases/latest"), env, ctx);
    assert.equal(await manifest.text(), "opennext:/api/desktop/releases/latest");
  } finally {
    if (previousCaches === undefined) delete globalThis.caches;
    else globalThis.caches = previousCaches;
    await rm(dir, { recursive: true, force: true });
  }
});

test("the rendered Web config runs the TLS guard before static assets", async () => {
  const config = JSON.parse(await renderComponent("web", resolveProfile(await loadProfile("ci"))));
  assert.equal(config.main, "worker.mjs");
  assert.equal(config.assets.run_worker_first, true);
});

test("smoke fails closed on HTTP 200, wrong redirects and network failures", async () => {
  for (const response of [new Response("ok"), Response.redirect("https://evil.example/", 308), Response.redirect("https://xmatrix.sh/", 308)]) {
    await assert.rejects(verifyHttpsRedirect("https://xmatrix.sh", async () => response));
  }
  await assert.rejects(verifyHttpsRedirect("https://xmatrix.sh", async () => { throw new Error("offline"); }));
  await verifyHttpsRedirect("https://xmatrix.sh", async (url, options) => {
    assert.equal(options.redirect, "manual");
    assert.equal(url.protocol, "http:");
    return Response.redirect(url.href.replace("http:", "https:"), 308);
  });
});
