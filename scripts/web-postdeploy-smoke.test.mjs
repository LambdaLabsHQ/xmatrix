import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { verifyWebDeployment } from "./web-postdeploy-smoke.mjs";

const sha = "a".repeat(40);
const lazyChunk = "/assets/nested/lazy.js";
const files = ["/assets/workspace.js", lazyChunk, "/_astro/site.js", "/_astro/site.css"];

async function deployment(t, wait = async () => {}) {
  const root = await mkdtemp(join(tmpdir(), "web-deployment-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const dir of ["assets/nested", "_astro"]) await mkdir(join(root, dir), { recursive: true });
  for (const path of [...files, "/assets/excluded.js.map"]) await writeFile(join(root, path), "fixture");
  const calls = new Map();
  const overrides = new Map();
  const server = createServer((req, res) => {
    const path = req.url;
    const count = (calls.get(path) ?? 0) + 1;
    calls.set(path, count);
    if (overrides.has(path)) return overrides.get(path)(res, count);
    if (path === "/api/web-build") return res.end(JSON.stringify({ buildId: sha }));
    if (path === "/app") return res.end(`<meta name="xmatrix-build-id" content="${sha}"><script type="module" src="/assets/workspace.js"></script>`);
    if (!files.includes(path)) return res.writeHead(404).end();
    res.setHeader("content-type", path.endsWith(".css") ? "text/css" : "text/javascript; charset=utf-8");
    res.end("content");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const origin = `http://127.0.0.1:${server.address().port}`;
  const verify = () => verifyWebDeployment(origin, sha, { assets: pathToFileURL(root + sep), wait });
  return { calls, overrides, verify };
}

test("the build may propagate for longer than 20 seconds but stale identity blocks the shell", async t => {
  let waited = 0;
  const { calls, overrides, verify } = await deployment(t, async ms => { waited += ms; });
  const previous = "b".repeat(40);
  overrides.set("/api/web-build", res => res.end(JSON.stringify({ buildId: previous })));
  await assert.rejects(verify, /Expected build/u);
  assert.ok(!calls.has("/app"));
  assert.ok(waited <= 90_000, "build propagation has a bounded backoff budget");
  assert.ok(calls.get("/api/web-build") <= 20, "the longer window must not add requests");

  waited = 0;
  overrides.set("/api/web-build", res => res.end(JSON.stringify({ buildId: waited >= 45_000 ? sha : previous })));
  assert.equal(await verify(), files.length);
  assert.equal(calls.get("/app"), 1);
});

test("checks all deployed chunks including lazy imports and retries only a transiently broken chunk", async t => {
  const { calls, overrides, verify } = await deployment(t);
  overrides.set(lazyChunk, (res, n) => n === 1 ? res.writeHead(500).end()
    : res.writeHead(200, { "content-type": "application/javascript" }).end("export {}"));
  assert.equal(await verify(), files.length);
  assert.equal(calls.get(lazyChunk), 2);
  assert.equal(calls.get("/_astro/site.css"), 1);
  assert.equal(calls.get("/assets/workspace.js"), 1);
  assert.ok(!calls.has("/assets/excluded.js.map"));
});

test("matching build API cannot hide a stale shell, an HTML fallback or a persistently broken asset", async t => {
  const { calls, overrides, verify } = await deployment(t);
  overrides.set("/app", res => res.end("<html>old build</html>"));
  await assert.rejects(verify, /Expected shell/u);
  assert.ok(!calls.has(lazyChunk));
  overrides.delete("/app");
  overrides.set(lazyChunk, res => res.writeHead(200, { "content-type": "text/html" }).end("<html></html>"));
  await assert.rejects(verify, /lazy.js: Unexpected asset type/u);
  overrides.set(lazyChunk, res => res.writeHead(500).end());
  await assert.rejects(verify, /lazy.js: HTTP 500/u);
});
