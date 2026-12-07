import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  DEFAULT_CANARY_PERCENT,
  DEFAULT_HOLD_SECONDS,
  deployWithCanary,
  isDurableObjectLifecycleRefusal,
  previousDeploymentVersion,
  secretNamesOfVersion,
  trafficArguments,
  versionIdForTag,
} from "./hub-canary-deploy.mjs";

const TAG = "a".repeat(40);
const PREVIOUS = "previous-version";
const NEXT = "next-version";

function harness({
  statusVersions = [{ version_id: PREVIOUS, percentage: 100 }],
  healthErrorAt = null,
  failOn = null,
  secretNames = ["XMATRIX_SECRET_CATALOG_KEY"],
} = {}) {
  const calls = [];
  const healthCalls = [];
  const sleeps = [];
  let healthRuns = 0;
  const run = async (args) => {
    calls.push(args.join(" "));
    if (failOn && failOn(args.join(" "))) throw new Error("injected failure");
    if (args[0] === "deployments" && args[1] === "status") {
      return { stdout: JSON.stringify({ versions: statusVersions }) };
    }
    if (args[0] === "versions" && args[1] === "list") {
      return { stdout: JSON.stringify([{ id: NEXT, annotations: { "workers/tag": TAG } }, { id: PREVIOUS }]) };
    }
    if (args[0] === "versions" && args[1] === "view") {
      return {
        stdout: JSON.stringify({
          resources: { bindings: secretNames.map((name) => ({ type: "secret_text", name })) },
        }),
      };
    }
    return { stdout: "" };
  };
  const health = async (options) => {
    healthCalls.push(options);
    healthRuns += 1;
    if (healthErrorAt !== null && healthRuns === healthErrorAt) throw new Error("canary is not healthy");
  };
  const sleep = async (ms) => { sleeps.push(ms); };
  return { calls, healthCalls, sleeps, run, health, sleep };
}

function options(parts) {
  return {
    run: parts.run,
    health: parts.health,
    sleep: parts.sleep,
    log: () => {},
    workerName: "xmatrix-hub",
    tag: TAG,
    config: "wrangler.generated.production.toml",
    secretsFile: "/tmp/secrets.json",
    outdir: "/tmp/bundle",
    url: "https://xmatrix-hub.example.test/",
    defines: ["XMATRIX_SENTRY_DSN:\"https://example.test/1\""],
    holdMs: 120_000,
  };
}

test("a release serves a canary split, verifies the new version, then takes 100%", async () => {
  const parts = harness();
  const result = await deployWithCanary(options(parts));

  assert.equal(result.mode, "canary");
  assert.equal(result.previousVersionId, PREVIOUS);
  assert.equal(result.versionId, NEXT);
  assert.equal(DEFAULT_CANARY_PERCENT, 10);
  assert.equal(DEFAULT_HOLD_SECONDS, 2);
  assert.match(parts.calls[0], /^deployments status --config wrangler\.generated\.production\.toml --name xmatrix-hub --json$/u);
  assert.ok(parts.calls[1].startsWith("versions upload"));
  assert.match(parts.calls[1], /--tag a{40}/u);
  assert.match(parts.calls[1], /--secrets-file \/tmp\/secrets\.json/u);
  assert.match(parts.calls[1], /--define XMATRIX_SENTRY_DSN:"https:\/\/example\.test\/1"/u);
  assert.match(parts.calls[2], /^versions list --config wrangler\.generated\.production\.toml --name xmatrix-hub --json$/u);
  assert.match(parts.calls[3], /^versions view next-version --config wrangler\.generated\.production\.toml --name xmatrix-hub --json$/u);
  assert.match(parts.calls[4], /versions deploy .*--config wrangler\.generated\.production\.toml .*--version-id next-version --percentage 10 --version-id previous-version --percentage 90/u);
  assert.deepEqual(parts.healthCalls, [
    { expectedSha: TAG, versionOverride: `xmatrix-hub="${NEXT}"` },
    { expectedSha: TAG, versionOverride: `xmatrix-hub="${NEXT}"` },
    { expectedSha: TAG },
  ]);
  assert.deepEqual(parts.sleeps, [120_000]);
  assert.match(parts.calls[5], new RegExp(`versions deploy .*--version-id ${NEXT} --percentage 100`, "u"));
});

test("direct Cloudflare REST API skips all wrangler control-plane spawns and uses uploaded Worker Version ID", async () => {
  const uploadedId = "3501810e-5a59-406b-ba73-19daa2e380c3";
  const wranglerCalls = [];
  const apiCalls = [];
  const parts = harness();
  const result = await deployWithCanary({
    ...options(parts),
    run: async (args) => {
      wranglerCalls.push(args.join(" "));
      return { stdout: `Total Upload: 100 KiB\nWorker Version ID: ${uploadedId}\n` };
    },
    api: {
      async getCurrentDeployment() {
        apiCalls.push("getCurrentDeployment");
        return { versions: [{ version_id: PREVIOUS, percentage: 100 }] };
      },
      async listVersions() {
        apiCalls.push("listVersions");
        return [];
      },
      async viewVersion(id) {
        apiCalls.push(`viewVersion:${id}`);
        return { resources: { bindings: [{ type: "secret_text", name: "XMATRIX_SECRET_CATALOG_KEY" }] } };
      },
      async createDeployment({ versions }) {
        apiCalls.push(`deploy:${versions.map((v) => `${v.versionId}@${v.percentage}`).join(",")}`);
        return { id: "dep" };
      },
    },
    holdMs: 2_000,
  });
  assert.equal(result.versionId, uploadedId);
  assert.equal(wranglerCalls.length, 1, "only versions upload runs Wrangler CLI");
  assert.ok(wranglerCalls[0].startsWith("versions upload"));
  assert.deepEqual(apiCalls, [
    "getCurrentDeployment",
    `viewVersion:${uploadedId}`,
    `deploy:${uploadedId}@10,${PREVIOUS}@90`,
    `deploy:${uploadedId}@100`,
  ]);
  assert.equal(parts.healthCalls.length, 3);
});

test("prebuilt Hub bundle uploads directly via Cloudflare REST with zero Wrangler CLI spawns", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "xmatrix-hub-prebuilt-"));
  try {
    const configPath = path.join(dir, "wrangler.toml");
    const secretsPath = path.join(dir, "secrets.json");
    writeFileSync(configPath, 'name = "xmatrix-hub"\n[vars]\nXMATRIX_SENTRY_RELEASE = "xmatrix-v4.16.1-beta.421"\n');
    writeFileSync(secretsPath, JSON.stringify({ XMATRIX_SECRET_CATALOG_KEY: "secret" }));
    const wranglerCalls = [];
    const uploaded = [];
    const parts = harness();
    const result = await deployWithCanary({
      ...options(parts),
      config: configPath,
      secretsFile: secretsPath,
      prebuiltBundleDir: dir,
      run: async (args) => { wranglerCalls.push(args.join(" ")); return { stdout: "" }; },
      api: {
        async getCurrentDeployment() { return { versions: [{ version_id: PREVIOUS, percentage: 100 }] }; },
        async uploadVersion(payload) { uploaded.push(payload); return { id: NEXT }; },
        async viewVersion() { return { resources: { bindings: [{ type: "secret_text", name: "XMATRIX_SECRET_CATALOG_KEY" }] } }; },
        async createDeployment() { return { id: "dep" }; },
      },
      holdMs: 0,
    });
    assert.equal(result.versionId, NEXT);
    assert.equal(wranglerCalls.length, 0, "zero Wrangler CLI spawns on prebuilt Hub REST upload");
    assert.equal(uploaded.length, 1);
    assert.equal(uploaded[0].config.vars.XMATRIX_SENTRY_RELEASE, "xmatrix-v4.16.1-beta.421");
    assert.deepEqual(uploaded[0].secrets, { XMATRIX_SECRET_CATALOG_KEY: "secret" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the uploaded version carries the selected secrets before any traffic", async () => {
  const parts = harness({ secretNames: ["XMATRIX_SECRET_CATALOG_KEY", "STRIPE_SECRET_KEY"] });
  await deployWithCanary({ ...options(parts), expectedSecretNames: ["STRIPE_SECRET_KEY"] });
  const view = parts.calls.findIndex((call) => call.startsWith("versions view"));
  const deploy = parts.calls.findIndex((call) => call.startsWith("versions deploy"));
  assert.ok(view > -1 && deploy > view, "the version is read before its first traffic split");
});

// beta.20 and beta.21 failed on 2026-11-20: Cloudflare had not yet listed the uploaded version, then could not view it.
test("a version Cloudflare has not caught up on yet is looked up again before any traffic", async () => {
  const parts = harness();
  let lists = 0;
  let views = 0;
  const run = parts.run;
  parts.run = async (args) => {
    if (args[0] === "versions" && args[1] === "list" && ++lists <= 3) {
      parts.calls.push(args.join(" "));
      return { stdout: JSON.stringify([{ id: PREVIOUS }]) };
    }
    if (args[0] === "versions" && args[1] === "view" && ++views <= 2) {
      parts.calls.push(args.join(" "));
      throw Object.assign(new Error("wrangler versions view failed (1)"),
        { stderr: "The requested Worker version could not be found, please check the ID being passed and try again. [code: 100146]" });
    }
    return run(args);
  };
  const result = await deployWithCanary(options(parts));
  assert.equal(result.mode, "canary");
  assert.equal(result.versionId, NEXT);
  assert.equal(lists, 4);
  assert.equal(views, 3);
});

test("a version view failing for another reason fails before any deployment", async () => {
  const parts = harness({ failOn: (call) => call.startsWith("versions view") });
  await assert.rejects(deployWithCanary(options(parts)), /injected failure/u);
  assert.equal(parts.calls.filter((call) => call.startsWith("versions view")).length, 1);
  assert.equal(parts.calls.some((call) => call.startsWith("versions deploy")), false);
});

test("a version missing a selected secret fails before any deployment", async () => {
  const parts = harness({ secretNames: ["XMATRIX_SECRET_CATALOG_KEY"] });
  await assert.rejects(
    deployWithCanary({ ...options(parts), expectedSecretNames: ["STRIPE_SECRET_KEY"] }),
    /required Worker secrets are missing: STRIPE_SECRET_KEY/u,
  );
  assert.ok(!parts.calls.some((call) => call.startsWith("versions deploy")));
  assert.ok(!parts.calls.some((call) => call.startsWith("deploy ")));
  assert.deepEqual(parts.healthCalls, []);
});

test("only secret_text bindings count as carried secrets", () => {
  assert.deepEqual(secretNamesOfVersion({
    resources: {
      bindings: [
        { type: "secret_text", name: "A" },
        { type: "plain_text", name: "B" },
        { type: "secret_text", name: "C" },
      ],
    },
  }), ["A", "C"]);
  assert.throws(() => secretNamesOfVersion({}), /no bindings/u);
});

test("a canary that fails verification rolls production back before failing the release", async () => {
  const parts = harness({ healthErrorAt: 1 });
  await assert.rejects(deployWithCanary(options(parts)), /canary verification failed: canary is not healthy; rolled back to previous-version/u);
  assert.ok(parts.calls.some((call) => call.includes(`--version-id ${PREVIOUS} --percentage 100`)));
  assert.ok(!parts.calls.some((call) => call.includes(`--version-id ${NEXT} --percentage 100`)));
  assert.equal(parts.healthCalls.length, 1);
});

test("a failing promotion rolls back and never reports the release as deployed", async () => {
  const parts = harness({ failOn: (call) => call.includes(`${NEXT} --percentage 100`) });
  await assert.rejects(deployWithCanary(options(parts)), /promotion failed: injected failure; rolled back to previous-version/u);
  assert.ok(parts.calls.some((call) => call.includes(`${PREVIOUS} --percentage 100`)));
});

test("a Durable Object lifecycle refusal deploys once and skips the canary", async () => {
  const parts = harness();
  const realRun = parts.run;
  parts.run = async (args) => {
    if (args[0] === "versions" && args[1] === "upload") {
      const error = new Error("wrangler versions upload failed (1): cannot upload a Durable Object migration");
      error.stderr = "A Durable Object class lifecycle change cannot be uploaded as a version.";
      throw error;
    }
    return realRun(args);
  };
  const result = await deployWithCanary(options(parts));
  assert.equal(result.mode, "single");
  assert.equal(result.reason, "durable-object-lifecycle");
  assert.ok(parts.calls.some((call) => call.startsWith("deploy ")));
  assert.ok(!parts.calls.some((call) => call.startsWith("versions deploy")));
  assert.deepEqual(parts.healthCalls, [{ expectedSha: TAG }]);
});

test("a first deployment takes all traffic without a rollback base", async () => {
  const parts = harness({ statusVersions: [] });
  const result = await deployWithCanary(options(parts));
  assert.equal(result.mode, "single");
  assert.equal(result.reason, "no-previous-deployment");
  assert.ok(!parts.calls.some((call) => call.includes("previous-version")));
  assert.deepEqual(parts.healthCalls, [{ expectedSha: TAG }]);
});

test("the newest version carrying the release tag is scheduled", () => {
  assert.equal(versionIdForTag([{ id: NEXT, annotations: { "workers/tag": TAG } }], TAG), NEXT);
  assert.equal(versionIdForTag([
    { id: "older", annotations: { "workers/tag": TAG }, metadata: { created_on: "2026-01-01T00:00:00Z" } },
    { id: "newer", annotations: { "workers/tag": TAG }, metadata: { created_on: "2026-01-02T00:00:00Z" } },
  ], TAG), "newer");
  assert.equal(versionIdForTag([{ id: NEXT }], TAG), null);
  assert.equal(versionIdForTag(undefined, TAG), null);
});

test("a split deployment, an incomplete one, or a missing id is not a rollback base", () => {
  assert.equal(previousDeploymentVersion({ versions: [{ version_id: PREVIOUS, percentage: 100 }] }), PREVIOUS);
  assert.equal(previousDeploymentVersion({ versions: [{ version_id: "new", percentage: 10 }, { version_id: PREVIOUS, percentage: 90 }] }), null);
  assert.equal(previousDeploymentVersion({ versions: [] }), null);
  assert.equal(previousDeploymentVersion({ versions: [{ version_id: PREVIOUS, percentage: 90 }] }), null);
  assert.equal(previousDeploymentVersion(undefined), null);
});

test("the first version takes 100% and a split keeps the configured percentage", () => {
  assert.deepEqual(trafficArguments("v", null, 10), ["--version-id", "v", "--percentage", "100"]);
  assert.deepEqual(trafficArguments("new", "old", 10),
    ["--version-id", "new", "--percentage", "10", "--version-id", "old", "--percentage", "90"]);
});

test("only a Durable Object lifecycle refusal skips the canary", () => {
  assert.equal(isDurableObjectLifecycleRefusal("Cannot upload Durable Object migration"), true);
  assert.equal(isDurableObjectLifecycleRefusal("error code 10211"), true);
  assert.equal(isDurableObjectLifecycleRefusal("Authentication error"), false);
  assert.equal(isDurableObjectLifecycleRefusal(undefined), false);
});

test("a deployment without its target URL or tag fails before touching production", async () => {
  const parts = harness();
  await assert.rejects(deployWithCanary({ ...options(parts), url: "" }), /missing required url/u);
  await assert.rejects(deployWithCanary({ ...options(parts), tag: "not-a-sha" }), /full Git SHA/u);
  assert.deepEqual(parts.calls, []);
});
