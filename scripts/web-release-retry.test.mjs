import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parse } from "yaml";
import { readLiveWebBuild } from "./stable-web-compatibility.mjs";
import { assertWebRetry } from "./web-release-retry.mjs";

const sha = "a".repeat(40);
const previous = "b".repeat(40);
const beta = "xmatrix-v5.1.14-beta.30";

test("a failed Web deployment cannot replay preflight over a later beta, even from the same source", () => {
  assert.throws(() => assertWebRetry(beta, sha, { version: "5.1.14-beta.31", buildId: previous }), /newer live Web/);
  assertWebRetry(beta, sha, { version: "5.1.14-beta.9", buildId: previous });
  assertWebRetry(beta, sha, { version: "5.1.14-beta.30", buildId: sha });
  assert.throws(() => assertWebRetry(beta, sha, { version: "5.1.14-beta.30", buildId: previous }), /Conflicting/);
  assert.throws(() => assertWebRetry(beta, sha, { version: "5.1.14-beta.29", buildId: sha }), /Conflicting/);
});

test("stable waves advance the stable Web or resume the exact build, with no cross-channel comparisons", () => {
  const wave = "xmatrix-v5.1.14+wave.2";
  assertWebRetry(wave, sha, { version: "5.1.13", buildId: previous });
  assertWebRetry(wave, sha, { version: "5.1.14", buildId: sha });
  assert.throws(() => assertWebRetry(wave, sha, { version: "5.1.15", buildId: previous }), /newer live Web/);
  assert.throws(() => assertWebRetry(wave, sha, { version: "5.1.14-beta.31", buildId: previous }), /live stable/);
  for (const live of [null, {}, { buildId: previous }, { version: "5.1.13", buildId: previous },
    { version: "invalid", buildId: previous }, { version: "5.1.14-beta.2", buildId: "short" }]) {
    assert.throws(() => assertWebRetry(beta, sha, live));
  }
});

test("a transient read is retried, but an unavailable Web never supplies a version", async () => {
  const origin = "https://beta.example.org";
  const wait = async () => {};
  const live = { version: "5.1.14-beta.31", buildId: previous };
  let calls = 0;
  const result = await readLiveWebBuild(origin, { wait, fetchImpl: async (url, options) => {
    assert.equal(url.href, origin + "/api/web-build");
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    return ++calls === 1 ? new Response(null, { status: 502 }) : Response.json(live);
  } });
  assert.equal(calls, 2);
  assert.deepEqual(result, live);
  await assert.rejects(readLiveWebBuild(origin, { wait, fetchImpl: async () => new Response(null, { status: 503 }) }), /503/);
});

test("both tagged Web traffic switches share a retry check inside the deployment lock", async () => {
  const { web } = parse(await readFile(new URL("../.github/workflows/server-release.yml", import.meta.url), "utf8")).jobs;
  assert.equal(web.concurrency.group, "web-production-deploy");
  const deploy = web.steps.findIndex(step => step.name === "Deploy tagged Web to production");
  const guard = web.steps[deploy - 1];
  assert.equal(guard.if, "github.run_attempt > 1");
  assert.equal(guard.run, 'node scripts/web-release-retry.mjs "$XMATRIX_APP_ORIGIN" "$GITHUB_REF_NAME" "$XMATRIX_DEPLOY_SHA"');
  assert.match(web.steps[deploy].run, /deploy-version/);
  assert.match(web.steps[deploy].run, /wrangler deploy/);
});
