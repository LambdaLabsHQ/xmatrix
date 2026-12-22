import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { readFile, mkdtemp, mkdir, writeFile, rm, cp, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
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

/** The Web's worker.mjs, with the modules it imports, with a stub HTML handler. The isolated deployment check runs on the real build in check-web-handoff.mjs. */
async function webWorkerFixture(prefix, fallbackSource) {
  const root = await mkdtemp(`${tmpdir()}/${prefix}`);
  const dir = `${root}/apps/web`;
  await mkdir(dir, { recursive: true });
  await writeFile(`${dir}/pages.mjs`, fallbackSource);
  await writeFile(`${dir}/worker.mjs`, `import { createNativeWebWorker } from "./worker/api-router.mjs";
    import fallbackHandler from "./pages.mjs";
    export default createNativeWebWorker({ fallbackHandler });`);
  await writeFile(`${root}/package.json`, '{"type":"module"}');
  const webPkg = JSON.parse(await readFile(new URL("../apps/web/package.json", import.meta.url), "utf8"));
  await writeFile(`${dir}/package.json`, JSON.stringify({ type: "module", ...(webPkg.imports ? { imports: webPkg.imports } : {}) }));
  await writeFile(`${root}/version.json`, await readFile(new URL("../version.json", import.meta.url)));
  // Static Node contract checks can run before `@xmatrix/protocol` has been built;
  // build it once on demand so every `@xmatrix/protocol/*` subpath resolves cleanly.
  if (!existsSync(new URL("../packages/protocol/dist/hub-transport.js", import.meta.url))) {
    execFileSync(process.platform === "win32" ? "pnpm.cmd" : "pnpm", ["--filter", "@xmatrix/protocol", "build"], {
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      stdio: "pipe",
    });
  }
  await symlink(
    fileURLToPath(new URL("../node_modules", import.meta.url)),
    `${root}/node_modules`,
    "junction",
  );
  await symlink(
    fileURLToPath(new URL("../packages", import.meta.url)),
    `${root}/packages`,
    "junction",
  );
  await symlink(
    fileURLToPath(new URL("../apps/web/node_modules", import.meta.url)),
    `${dir}/node_modules`,
    "junction",
  );
  await mkdir(`${dir}/src/lib`, { recursive: true });
  await symlink(
    fileURLToPath(new URL("../apps/web/src/generated", import.meta.url)),
    `${dir}/src/generated`,
    "junction",
  );
  for (const file of ["app-shell-route.ts", "xmatrix-proxy-routes.ts", "xmatrix-proxy-handlers.ts"]) {
    await cp(fileURLToPath(new URL(`../apps/web/src/lib/${file}`, import.meta.url)), `${dir}/src/lib/${file}`);
  }
  const workerModules = [
    "worker-runtime.mjs",
    "web-environment.mjs",
    "site-host.mjs",
    "release-download.mjs",
    "public-share-cache.mjs",
    "edge-hub-proxy.mjs",
  ];
  for (const file of workerModules) {
    await writeFile(`${dir}/${file}`, await readFile(new URL(`../apps/web/${file}`, import.meta.url)));
  }
  await cp(fileURLToPath(new URL("../apps/web/worker", import.meta.url)), `${dir}/worker`, { recursive: true });
  return root;
}

test("Web redirects before assets or the page handler and preserves secure routing", async () => {
  const dir = await webWorkerFixture("xmatrix-https-",
    'export default { fetch: () => new Response("app") };');
  try {
    const { default: worker } = await import(pathToFileURL(`${dir}/apps/web/worker.mjs`));
    assert.equal(typeof worker.fetch, "function");
    for (const path of ["/", "/favicon.ico", "/assets/a.js", "/api/auth?q=a%2Fb"]) {
      for (const method of ["GET", "HEAD", "POST", "OPTIONS"]) {
        const response = await worker.fetch(new Request(`http://xmatrix.sh${path}`, { method, headers: { "x-forwarded-proto": "https" } }), {}, {});
        assert.equal(response.status, 308);
        assert.equal(response.headers.get("location"), `https://xmatrix.sh${path}`);
      }
    }
    for (const method of ["GET", "HEAD"]) {
      for (const [path, status, immutable] of [
        ["/assets/main-app-0123456789abcdef.js", 200, true],
        ["/_astro/page.0123456789abcdef.js", 304, true],
        ["/assets/style-0123456789abcdef.css", 200, true],
        ["/assets/main-app-0123456789abcdef.js", 500, false],
        ["/assets/main-app-0123456789abcdef.js", 302, false],
        ["/assets/main.js", 200, false],
        ["/assets/development/_buildManifest.js", 200, false],
        ["/assets/app-AbCdEf12.js", 200, true],
        ["/_astro/page.AbCdEf12.css", 200, true],
        ["/static/mermaid/12.4.1/mermaid.esm.min.mjs", 200, true],
        ["/app", 200, false],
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
    const { default: worker } = await import(pathToFileURL(`${dir}/apps/web/worker.mjs`));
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
            "x-xmatrix-shell": "1",
          },
        });
      },
    };
  `);
  try {
    const { default: worker } = await import(pathToFileURL(`${dir}/apps/web/worker.mjs`));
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
            "x-xmatrix-shell": "1",
          },
        });
      },
    };
  `);
  try {
    const { default: worker } = await import(pathToFileURL(`${dir}/apps/web/worker.mjs`));
    const env = { ASSETS: { fetch: async () => new Response(null, { status: 404 }) } };
    const first = await worker.fetch(new Request("https://xmatrix.sh/app"), env, {});
    assert.equal(first.status, 200);
    assert.equal(first.headers.get("cache-control"), "public, max-age=0, must-revalidate");
    assert.equal(await first.text(), "<!doctype html><html><body>shell-1</body></html>");

    // Second canonical /app* route reuses the settled shell without re-entering the page handler.
    const second = await worker.fetch(new Request("https://xmatrix.sh/app/acme/channels/general--1"), env, {});
    assert.equal(second.status, 200);
    assert.equal(await second.text(), "<!doctype html><html><body>shell-1</body></html>");

    // Matching If-None-Match returns 304 Not Modified with empty body.
    const notModified = await worker.fetch(new Request("https://xmatrix.sh/app", {
      headers: { "if-none-match": '"shell-v1"' },
    }), env, {});
    assert.equal(notModified.status, 304);
    assert.equal(await notModified.text(), "");

    // RSC flight requests bypass the HTML fast-path and still reach the page handler.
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
      return new Response("page:" + path, { headers: { "cache-control": cacheControl, etag: "page-hash", "x-pages-cache": "HIT" } });
    } };`);
  try {
    const { default: worker } = await import(pathToFileURL(`${dir}/apps/web/worker.mjs`));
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
    const { default: worker } = await import(pathToFileURL(`${dir}/apps/web/worker.mjs`));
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

async function withFakeReleaseEdgeCache(prefix, fallbackCode, run) {
  const dir = await webWorkerFixture(prefix, fallbackCode);
  const previousCaches = globalThis.caches;
  const stored = new Map();
  globalThis.caches = {
    default: {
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
    },
  };
  try {
    const { default: worker } = await import(pathToFileURL(`${dir}/apps/web/worker.mjs`));
    const pending = [];
    const ctx = { waitUntil: (promise) => pending.push(promise) };
    await run({ worker, stored, pending, ctx });
  } finally {
    if (previousCaches === undefined) delete globalThis.caches;
    else globalThis.caches = previousCaches;
    await rm(dir, { recursive: true, force: true });
  }
}

function r2ObjectReply(bytes, contentType, httpEtag, range) {
  const slice = range ? bytes.subarray(range.offset, range.offset + range.length) : bytes;
  return {
    body: new Response(slice).body,
    size: bytes.byteLength,
    httpEtag,
    writeHttpMetadata(headers) {
      headers.set("content-type", contentType);
    },
  };
}

test("Web serves R2 release downloads directly from worker with SHA-256 edge caching and falls back to the page handler for manifests", async () => {
  await withFakeReleaseEdgeCache(
    "xmatrix-r2-edge-cache-",
    `export default { fetch: (request) => {
      const path = new URL(request.url).pathname;
      return new Response("pages:" + path, { status: 200 });
    } };`,
    async ({ worker, stored, pending, ctx }) => {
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
            return r2ObjectReply(payload, "application/x-apple-diskimage", '"dmg-etag"', options?.range);
          },
        },
      };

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

      // 5. Manifest routes are now answered natively by the Worker directly from R2 (no the page handler fallback).
      const manifest = await worker.fetch(new Request("https://xmatrix.sh/api/desktop/releases/latest"), env, ctx);
      assert.equal(manifest.status, 200);
      const manifestBody = await manifest.json();
      assert.equal(manifestBody.version, "4.9.1");
      assert.equal(manifestBody.assets[0]?.name, "xMatrix-4.9.1-arm64.dmg");
    },
  );
});

test("Web accelerates release downloads with pointer caching, multi-range multipart/byteranges, historical blockmaps, and gzip negotiation", async () => {
  await withFakeReleaseEdgeCache(
    "xmatrix-r2-download-perf-",
    `export default { fetch: () => new Response("pages", { status: 200 }) };`,
    async ({ worker, pending, ctx }) => {
      const desktopPayload = new TextEncoder().encode("0123456789abcdefghijklmnopqrstuvwxyz");
      const oldBlockmapPayload = new TextEncoder().encode("old-blockmap-bytes");
      const betaBlockmapPayload = new TextEncoder().encode("beta-blockmap-bytes");
      const cliRawPayload = new TextEncoder().encode("raw-cli-binary-payload-0123456789");
      const cliGzPayload = new Uint8Array([0x1f, 0x8b, 0x08, 0x00, 0x01, 0x02, 0x03, 0x04]);

      let activeDesktopVersion = "5.1.5";
      let pointerReads = 0;
      let desktopSpanReads = 0;
      let cliGzReads = 0;
      const objects = new Map([
        ["releases/desktop-v5.1.5/xMatrix-5.1.5-x64.exe", { bytes: desktopPayload, contentType: "application/vnd.microsoft.portable-executable", etag: '"exe-515"' }],
        ["releases/desktop-v5.1.6/xMatrix-5.1.6-x64.exe", { bytes: desktopPayload, contentType: "application/vnd.microsoft.portable-executable", etag: '"exe-516"' }],
        ["releases/desktop-v5.1.4/xMatrix-5.1.4-x64.exe.blockmap", { bytes: oldBlockmapPayload, contentType: "application/octet-stream", etag: '"bm-514"' }],
        ["releases/desktop-v5.1.4/xmatrix-r2-manifest.json", {
          bytes: new TextEncoder().encode(JSON.stringify({
            schemaVersion: 1,
            prefix: "releases/desktop-v5.1.4",
            files: [{
              name: "xMatrix-5.1.4-x64.exe.blockmap",
              key: "releases/desktop-v5.1.4/xMatrix-5.1.4-x64.exe.blockmap",
              size: oldBlockmapPayload.byteLength,
              contentType: "application/octet-stream",
              sha256: "b".repeat(64),
            }],
          })),
          contentType: "application/json",
          etag: '"manifest-514"',
        }],
        ["releases/desktop-v5.1.6-beta.1/xMatrix-5.1.6-beta.1-x64.exe.blockmap", { bytes: betaBlockmapPayload, contentType: "application/octet-stream", etag: '"bm-beta"' }],
        ["releases/desktop-v5.1.6-beta.1/xmatrix-r2-manifest.json", {
          bytes: new TextEncoder().encode(JSON.stringify({
            schemaVersion: 1,
            prefix: "releases/desktop-v5.1.6-beta.1",
            files: [{
              name: "xMatrix-5.1.6-beta.1-x64.exe.blockmap",
              key: "releases/desktop-v5.1.6-beta.1/xMatrix-5.1.6-beta.1-x64.exe.blockmap",
              size: betaBlockmapPayload.byteLength,
              contentType: "application/octet-stream",
              sha256: "c".repeat(64),
            }],
          })),
          contentType: "application/json",
          etag: '"manifest-beta"',
        }],
        ["releases/cli-v5.1.6/xmatrix-linux-x64", { bytes: cliRawPayload, contentType: "application/octet-stream", etag: '"cli-raw"' }],
        ["releases/cli-v5.1.6/xmatrix-linux-x64.gz", { bytes: cliGzPayload, contentType: "application/gzip", etag: '"cli-gz"' }],
      ]);

      const env = {
        ASSETS: { fetch: async () => new Response(null, { status: 404 }) },
        RELEASE_ASSETS: {
          async get(key, options) {
            if (key === "channels/desktop/stable.json") {
              pointerReads += 1;
              const json = JSON.stringify({
                schemaVersion: 1,
                component: "desktop",
                channel: "stable",
                releaseTag: `desktop-v${activeDesktopVersion}`,
                prefix: `releases/desktop-v${activeDesktopVersion}`,
                files: [{
                  name: `xMatrix-${activeDesktopVersion}-x64.exe`,
                  key: `releases/desktop-v${activeDesktopVersion}/xMatrix-${activeDesktopVersion}-x64.exe`,
                  size: desktopPayload.byteLength,
                  contentType: "application/vnd.microsoft.portable-executable",
                  sha256: activeDesktopVersion === "5.1.5" ? "1".repeat(64) : "2".repeat(64),
                }],
              });
              return { body: new Response(json).body, size: json.length, httpEtag: '"ptr-desktop"', writeHttpMetadata() {} };
            }
            if (key === "channels/desktop/dev.json") {
              const json = JSON.stringify({
                schemaVersion: 1,
                component: "desktop",
                channel: "dev",
                releaseTag: "desktop-v5.1.6-beta.2",
                prefix: "releases/desktop-v5.1.6-beta.2",
                files: [{
                  name: "xMatrix-5.1.6-beta.2-x64.exe",
                  key: "releases/desktop-v5.1.6-beta.2/xMatrix-5.1.6-beta.2-x64.exe",
                  size: desktopPayload.byteLength,
                  contentType: "application/vnd.microsoft.portable-executable",
                  sha256: "3".repeat(64),
                }],
              });
              return { body: new Response(json).body, size: json.length, httpEtag: '"ptr-dev"', writeHttpMetadata() {} };
            }
            if (key === "channels/cli/stable.json") {
              const json = JSON.stringify({
                schemaVersion: 1,
                component: "cli",
                channel: "stable",
                releaseTag: "cli-v5.1.6",
                prefix: "releases/cli-v5.1.6",
                files: [
                  {
                    name: "xmatrix-linux-x64",
                    key: "releases/cli-v5.1.6/xmatrix-linux-x64",
                    size: cliRawPayload.byteLength,
                    contentType: "application/octet-stream",
                    sha256: "4".repeat(64),
                  },
                  {
                    name: "xmatrix-linux-x64.gz",
                    key: "releases/cli-v5.1.6/xmatrix-linux-x64.gz",
                    size: cliGzPayload.byteLength,
                    contentType: "application/gzip",
                    sha256: "5".repeat(64),
                  },
                ],
              });
              return { body: new Response(json).body, size: json.length, httpEtag: '"ptr-cli"', writeHttpMetadata() {} };
            }
            const entry = objects.get(key);
            if (!entry) return null;
            if (key === "releases/desktop-v5.1.5/xMatrix-5.1.5-x64.exe" && options?.range) desktopSpanReads += 1;
            if (key === "releases/cli-v5.1.6/xmatrix-linux-x64.gz") cliGzReads += 1;
            return r2ObjectReply(entry.bytes, entry.contentType, entry.etag, options?.range);
          },
        },
      };

      // 1. Multi-range differential request returns RFC 9110 multipart/byteranges with coalesced span read.
      const multiRange = await worker.fetch(
        new Request("https://xmatrix.page/api/desktop/releases/stable/xMatrix-5.1.5-x64.exe", {
          headers: { range: "bytes=0-3, 10-14, 16-19" },
        }),
        env,
        ctx,
      );
      assert.equal(multiRange.status, 206);
      const contentType = multiRange.headers.get("content-type") || "";
      const boundaryMatch = /^multipart\/byteranges;\s*boundary=([^\s;]+)$/u.exec(contentType);
      assert.ok(boundaryMatch, `Expected multipart/byteranges header, got ${contentType}`);
      const boundary = boundaryMatch[1];
      const multiBody = await multiRange.text();
      assert.equal(Buffer.byteLength(multiBody), Number(multiRange.headers.get("content-length")));
      assert.ok(multiBody.startsWith(`--${boundary}\r\n`), "first part must start directly with --boundary\\r\\n for electron-updater DataSplitter");
      assert.ok(multiBody.includes("Content-Range: bytes 0-3/36\r\n\r\n0123\r\n"));
      assert.ok(multiBody.includes("Content-Range: bytes 10-14/36\r\n\r\nabcde\r\n"));
      assert.ok(multiBody.includes("Content-Range: bytes 16-19/36\r\n\r\nghij"));
      assert.ok(multiBody.endsWith(`\r\n--${boundary}--\r\n`));
      assert.equal(desktopSpanReads, 1, "adjacent ranges should coalesce into a single R2 span fetch");
      assert.equal(pointerReads, 1);

      // 2. Subsequent multi-range HEAD uses cached pointer (0 extra R2 pointer reads) and exact Content-Length.
      const multiHead = await worker.fetch(
        new Request("https://xmatrix.page/api/desktop/releases/stable/xMatrix-5.1.5-x64.exe", {
          method: "HEAD",
          headers: { range: "bytes=10-12, 0-2" },
        }),
        env,
        ctx,
      );
      assert.equal(multiHead.status, 206);
      assert.equal(await multiHead.text(), "");
      assert.equal(pointerReads, 1, "channel pointer should be served from isolate cache");

      // 3. Historical stable `.blockmap` resolves from sealed R2 manifest; beta `.blockmap` is refused on stable.
      const oldBlockmap = await worker.fetch(
        new Request("https://xmatrix.page/api/desktop/releases/stable/xMatrix-5.1.4-x64.exe.blockmap"),
        env,
        ctx,
      );
      assert.equal(oldBlockmap.status, 200);
      assert.equal(oldBlockmap.headers.get("cache-control"), "public, max-age=31536000, immutable");
      assert.equal(await oldBlockmap.text(), "old-blockmap-bytes");

      const blockedBetaBlockmap = await worker.fetch(
        new Request("https://xmatrix.page/api/desktop/releases/stable/xMatrix-5.1.6-beta.1-x64.exe.blockmap"),
        env,
        ctx,
      );
      assert.equal(blockedBetaBlockmap.status, 404);

      const devBetaBlockmap = await worker.fetch(
        new Request("https://xmatrix.page/api/desktop/releases/dev/xMatrix-5.1.6-beta.1-x64.exe.blockmap"),
        env,
        ctx,
      );
      assert.equal(devBetaBlockmap.status, 200);
      assert.equal(await devBetaBlockmap.text(), "beta-blockmap-bytes");

      // 4. Stale pointer cache auto-refreshes once when a newly published versioned asset arrives.
      activeDesktopVersion = "5.1.6";
      const newlyPublished = await worker.fetch(
        new Request("https://xmatrix.page/api/desktop/releases/stable/xMatrix-5.1.6-x64.exe"),
        env,
        ctx,
      );
      assert.equal(newlyPublished.status, 200);
      assert.equal(await newlyPublished.text(), "0123456789abcdefghijklmnopqrstuvwxyz");
      assert.ok(pointerReads >= 2);

      // 5. CLI pre-compressed `.gz` sibling negotiation serves gzip with encodeBody:"manual" (avoiding workerd double-gzip) and raw bytes otherwise.
      const RealResponse = globalThis.Response;
      const recordedEncodeBody = [];
      globalThis.Response = class RecordingResponse extends RealResponse {
        constructor(body, init) {
          super(body, init);
          if (new Headers(init?.headers).get("content-encoding") === "gzip") {
            recordedEncodeBody.push(init?.encodeBody);
          }
        }
      };
      let gzFirst;
      let gzCached;
      try {
        gzFirst = await worker.fetch(
          new Request("https://xmatrix.page/api/cli/releases/latest/xmatrix-linux-x64", {
            headers: { "accept-encoding": "zstd, gzip, deflate" },
          }),
          env,
          ctx,
        );
        assert.equal(gzFirst.status, 200);
        assert.equal(gzFirst.headers.get("content-encoding"), "gzip");
        assert.equal(gzFirst.headers.get("vary"), "Accept-Encoding");
        assert.equal(gzFirst.headers.get("content-disposition"), 'attachment; filename="xmatrix-linux-x64"');
        assert.equal(gzFirst.headers.get("content-length"), String(cliGzPayload.byteLength));
        assert.deepEqual(new Uint8Array(await gzFirst.arrayBuffer()), cliGzPayload);
        await Promise.all(pending.splice(0));

        gzCached = await worker.fetch(
          new Request("https://xmatrix.page/api/cli/releases/latest/xmatrix-linux-x64", {
            headers: { "accept-encoding": "gzip" },
          }),
          env,
          ctx,
        );
        assert.equal(gzCached.status, 200);
        assert.equal(gzCached.headers.get("cf-cache-status"), "HIT");
        assert.equal(gzCached.headers.get("content-encoding"), "gzip");
        assert.deepEqual(new Uint8Array(await gzCached.arrayBuffer()), cliGzPayload);
        assert.equal(cliGzReads, 2); // 1 initial stream + 1 edge warm; 2nd request served from edge cache
      } finally {
        globalThis.Response = RealResponse;
      }
      assert.deepEqual(recordedEncodeBody, ["manual", "manual"]);

      const rawNoGzip = await worker.fetch(
        new Request("https://xmatrix.page/api/cli/releases/latest/xmatrix-linux-x64"),
        env,
        ctx,
      );
      assert.equal(rawNoGzip.status, 200);
      assert.equal(rawNoGzip.headers.get("content-encoding"), null);
      assert.equal(rawNoGzip.headers.get("vary"), "Accept-Encoding");
      assert.equal(await rawNoGzip.text(), "raw-cli-binary-payload-0123456789");

      const rawRejectedGzip = await worker.fetch(
        new Request("https://xmatrix.page/api/cli/releases/latest/xmatrix-linux-x64", {
          headers: { "accept-encoding": "gzip;q=0" },
        }),
        env,
        ctx,
      );
      assert.equal(rawRejectedGzip.status, 200);
      assert.equal(rawRejectedGzip.headers.get("content-encoding"), null);
      assert.equal(await rawRejectedGzip.text(), "raw-cli-binary-payload-0123456789");

      const rangeNoGzip = await worker.fetch(
        new Request("https://xmatrix.page/api/cli/releases/latest/xmatrix-linux-x64", {
          headers: { "accept-encoding": "gzip", range: "bytes=0-2" },
        }),
        env,
        ctx,
      );
      assert.equal(rangeNoGzip.status, 206);
      assert.equal(rangeNoGzip.headers.get("content-encoding"), null);
      assert.equal(await rangeNoGzip.text(), "raw");
    },
  );
});

test("Web supports immutable versioned CLI routes, CDN origin redirects, and strict download-host isolation", async () => {
  await withFakeReleaseEdgeCache(
    "xmatrix-r2-cdn-origin-",
    `export default { fetch: () => new Response("pages-app", { status: 200 }) };`,
    async ({ worker, ctx }) => {
      const cliBytes = new TextEncoder().encode("cli-v517-raw-binary");
      const cliGzBytes = new Uint8Array([0x1f, 0x8b, 0x08, 0x00, 0x11, 0x22, 0x33]);
      const dmgBytes = new TextEncoder().encode("dmg-v517-payload");
      const ymlBytes = new TextEncoder().encode("version: 5.1.7\npath: xMatrix-5.1.7-arm64.zip\n");
      const cliManifest = JSON.stringify({
        schemaVersion: 1,
        component: "cli",
        channel: "stable",
        releaseTag: "cli-v5.1.7",
        prefix: "releases/cli-v5.1.7",
        files: [
          {
            name: "xmatrix-linux-x64",
            key: "releases/cli-v5.1.7/xmatrix-linux-x64",
            size: cliBytes.byteLength,
            contentType: "application/octet-stream",
            sha256: "1".repeat(64),
          },
          {
            name: "xmatrix-linux-x64.gz",
            key: "releases/cli-v5.1.7/xmatrix-linux-x64.gz",
            size: cliGzBytes.byteLength,
            contentType: "application/gzip",
            sha256: "2".repeat(64),
          },
        ],
      });
      const desktopPointer = JSON.stringify({
        schemaVersion: 1,
        component: "desktop",
        channel: "stable",
        releaseTag: "desktop-v5.1.7",
        prefix: "releases/desktop-v5.1.7",
        files: [
          {
            name: "xMatrix-5.1.7-arm64.dmg",
            key: "releases/desktop-v5.1.7/xMatrix-5.1.7-arm64.dmg",
            size: dmgBytes.byteLength,
            contentType: "application/x-apple-diskimage",
            sha256: "3".repeat(64),
          },
          {
            name: "latest-mac.yml",
            key: "releases/desktop-v5.1.7/latest-mac.yml",
            size: ymlBytes.byteLength,
            contentType: "application/yaml",
            sha256: "4".repeat(64),
          },
        ],
      });
      const env = {
        XMATRIX_APP_ORIGIN: "https://xmatrix.page",
        XMATRIX_RELEASE_DOWNLOAD_ORIGIN: "https://dl.xmatrix.page",
        XMATRIX_RELEASE_DOWNLOAD_PULL_ORIGIN: "https://dl-origin.xmatrix.page",
        ASSETS: { fetch: async () => new Response(null, { status: 404 }) },
        RELEASE_ASSETS: {
          async get(objectKey, options) {
            if (objectKey === "channels/cli/stable.json" || objectKey === "releases/cli-v5.1.7/xmatrix-r2-manifest.json") {
              return { body: new Response(cliManifest).body, size: cliManifest.length, httpEtag: '"cli-m"', writeHttpMetadata() {} };
            }
            if (objectKey === "channels/desktop/stable.json") {
              return { body: new Response(desktopPointer).body, size: desktopPointer.length, httpEtag: '"desk-p"', writeHttpMetadata() {} };
            }
            if (objectKey === "releases/cli-v5.1.7/xmatrix-linux-x64") {
              return r2ObjectReply(cliBytes, "application/octet-stream", '"cli-raw"', options?.range);
            }
            if (objectKey === "releases/cli-v5.1.7/xmatrix-linux-x64.gz") {
              return r2ObjectReply(cliGzBytes, "application/gzip", '"cli-gz"', options?.range);
            }
            if (objectKey === "releases/desktop-v5.1.7/xMatrix-5.1.7-arm64.dmg") {
              return r2ObjectReply(dmgBytes, "application/x-apple-diskimage", '"dmg-raw"', options?.range);
            }
            if (objectKey === "releases/desktop-v5.1.7/latest-mac.yml") {
              return r2ObjectReply(ymlBytes, "application/yaml", '"yml-raw"', options?.range);
            }
            return null;
          },
        },
      };

      // 1. Main origin redirects mutable aliases and CLI binaries to canonical immutable CDN URLs.
      const dmgRedirect = await worker.fetch(new Request("https://xmatrix.page/api/desktop/releases/stable/latest-arm64.dmg"), env, ctx);
      assert.equal(dmgRedirect.status, 302);
      assert.equal(dmgRedirect.headers.get("location"), "https://dl.xmatrix.page/api/desktop/releases/stable/xMatrix-5.1.7-arm64.dmg");
      assert.equal(dmgRedirect.headers.get("cache-control"), "no-store");

      const cliRedirect = await worker.fetch(new Request("https://xmatrix.page/api/cli/releases/latest/xmatrix-linux-x64"), env, ctx);
      assert.equal(cliRedirect.status, 302);
      assert.equal(cliRedirect.headers.get("location"), "https://dl.xmatrix.page/api/cli/releases/v/5.1.7/xmatrix-linux-x64");
      assert.equal(cliRedirect.headers.get("cache-control"), "no-store");

      // 2. Updater metadata YAML stays unredirected (200 no-store) on main origin.
      const ymlDirect = await worker.fetch(new Request("https://xmatrix.page/api/desktop/releases/stable/latest-mac.yml"), env, ctx);
      assert.equal(ymlDirect.status, 200);
      assert.equal(ymlDirect.headers.get("cache-control"), "no-store");
      assert.match(await ymlDirect.text(), /version: 5\.1\.7/u);

      // 3. Dedicated CDN pull origin serves immutable versioned CLI directly (no loop) with gzip negotiation.
      const pullCliGz = await worker.fetch(
        new Request("https://dl-origin.xmatrix.page/api/cli/releases/v/5.1.7/xmatrix-linux-x64", {
          headers: { "accept-encoding": "gzip" },
        }),
        env,
        ctx,
      );
      assert.equal(pullCliGz.status, 200);
      assert.equal(pullCliGz.headers.get("cache-control"), "public, max-age=31536000, immutable");
      assert.equal(pullCliGz.headers.get("content-encoding"), "gzip");
      assert.equal(pullCliGz.headers.get("vary"), "Accept-Encoding");
      assert.deepEqual(new Uint8Array(await pullCliGz.arrayBuffer()), cliGzBytes);

      const pullDmg = await worker.fetch(
        new Request("https://dl-origin.xmatrix.page/api/desktop/releases/stable/xMatrix-5.1.7-arm64.dmg"),
        env,
        ctx,
      );
      assert.equal(pullDmg.status, 200);
      assert.equal(pullDmg.headers.get("cache-control"), "public, max-age=31536000, immutable");
      assert.equal(await pullDmg.text(), "dmg-v517-payload");

      // 4. Download / pull hosts strictly block app/auth routes with 404.
      for (const blockedUrl of [
        "https://dl-origin.xmatrix.page/app",
        "https://dl-origin.xmatrix.page/login",
        "https://dl.xmatrix.page/app",
      ]) {
        const blocked = await worker.fetch(new Request(blockedUrl), env, ctx);
        assert.equal(blocked.status, 404);
        assert.equal(blocked.headers.get("cache-control"), "no-store");
      }
    },
  );
});

test("the rendered Web config runs the TLS guard before static assets", async () => {
  const config = JSON.parse(await renderComponent("web", resolveProfile(await loadProfile("ci"))));
  assert.equal(config.main, "dist/worker/worker.mjs");
  assert.equal(config.assets.directory, "dist/worker/assets");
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
