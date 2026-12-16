import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { appleClient, appleToken, AppleApiError } from "./app-store-connect.mjs";
import { findBuild, releaseToApple, validateMetadata, waitForValidBuild } from "./ios-app-store.mjs";

const metadata = JSON.parse(readFileSync(new URL("../apps/ios/app-store/metadata.json", import.meta.url), "utf8"));
const key = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const credentials = { keyId: "TESTKEY", issuerId: "test-issuer", privateKey: key.privateKey };

function fixture(options = {}) {
  const writes = [];
  const build = { id: "exact-build", attributes: { version: "12345", processingState: "VALID", expired: false, ...options.build } };
  const betaGroups = options.betaGroups ?? [
    {
      id: "group-beta",
      attributes: { name: "LambdaLabs", isInternalGroup: true, hasAccessToAllBuilds: false },
    },
  ];
  const api = {
    async list(path) {
      const url = new URL(path, "https://api.appstoreconnect.apple.com");
      if (url.pathname === "/v1/builds") {
        assert.equal(url.searchParams.get("filter[version]"), "12345");
        assert.equal(url.searchParams.get("filter[preReleaseVersion.version]"), "1.0.200");
        assert.equal(url.searchParams.get("filter[app]"), "app");
        assert.equal(url.searchParams.get("filter[preReleaseVersion.platform]"), "IOS");
        return options.builds ?? [build];
      }
      if (url.pathname === "/v1/apps/app/betaGroups") {
        return betaGroups;
      }
      throw new Error(`Unexpected list ${path}`);
    },
    async request(path, method = "GET", data) {
      if (method !== "GET") {
        writes.push({ path, method, data });
        if (method === "POST" && /^\/v1\/betaGroups\/[^/]+\/relationships\/builds$/.test(path)) {
          return null;
        }
      }
      throw new Error(`Unexpected request ${method} ${path}`);
    },
  };
  return { api, writes };
}

test("public metadata has only publishable fields and respects Apple limits", () => {
  assert.equal(validateMetadata(metadata), metadata);
  assert.throws(() => validateMetadata({ ...metadata, demoAccountPassword: "SENSITIVE_TEST_SENTINEL" }), /schema/);
  assert.throws(() => validateMetadata({ ...metadata, localizations: [{ ...metadata.localizations[0], description: "x".repeat(4001) }] }), /description/);
  assert.throws(() => validateMetadata({ ...metadata, localizations: [{ ...metadata.localizations[0], supportUrl: "https://other.invalid" }] }), /URL/);
  for (const link of ["https://www.apple.com/legal/internet-services/itunes/dev/stdeula/", "https://xmatrix.page/privacy"]) {
    const description = metadata.localizations[0].description.split(link).join("");
    assert.throws(() => validateMetadata({ ...metadata, localizations: [{ ...metadata.localizations[0], description }] }), /must link/);
  }
});

test("polling is bounded; expired, invalid and ambiguous exact builds fail closed", async () => {
  await assert.rejects(waitForValidBuild(fixture({ build: { processingState: "PROCESSING" } }).api, { appId: "app", version: "1.0.200", buildNumber: "12345", waitFor: async () => {}, attempts: 2 }), /timed out/);
  await assert.rejects(findBuild(fixture({ build: { expired: true } }).api, { appId: "app", version: "1.0.200", buildNumber: "12345" }), /expired or invalid/);
  await assert.rejects(findBuild(fixture({ build: { processingState: "INVALID" } }).api, { appId: "app", version: "1.0.200", buildNumber: "12345" }), /expired or invalid/);
  await assert.rejects(findBuild(fixture({ builds: [{ id: "1", attributes: { version: "12345" } }, { id: "2", attributes: { version: "12345" } }] }).api, { appId: "app", version: "1.0.200", buildNumber: "12345" }), /Ambiguous/);
  await assert.rejects(findBuild(fixture({ build: { version: "99999" } }).api, { appId: "app", version: "1.0.200", buildNumber: "12345" }), /mismatched/);
});

test("Apple JWT is short-lived and has a valid ES256 signature", () => {
  const jwt = appleToken({ ...credentials, now: 1_000_000 });
  const [header, payload, signature] = jwt.split(".");
  const claims = JSON.parse(Buffer.from(payload, "base64url"));
  assert.equal(claims.exp - claims.iat, 610);
  assert.equal(claims.aud, "appstoreconnect-v1");
  assert.ok(verify("sha256", Buffer.from(`${header}.${payload}`), { key: key.publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url")));
});

test("client rejects foreign pagination and redirects; no private body or token in errors", async () => {
  let calls = 0;
  const api = appleClient({ ...credentials, fetchImpl: async (_url, init) => {
    calls++; assert.equal(init.redirect, "error");
    return new Response(JSON.stringify({ data: [], links: { next: "https://attacker.invalid/v1/apps" } }));
  } });
  await assert.rejects(api.list("/v1/apps"), /destination/);
  assert.equal(calls, 1);
  const bad = appleClient({ ...credentials, fetchImpl: async () => new Response("SENSITIVE_TEST_SENTINEL", { status: 403 }) });
  await assert.rejects(bad.request("/v1/apps", "POST", { private: "SENSITIVE_TEST_SENTINEL" }), (error) => error instanceof AppleApiError && !error.message.includes("SENSITIVE"));
  const malformed = appleClient({ ...credentials, fetchImpl: async () => new Response("SENSITIVE_TEST_SENTINEL") });
  await assert.rejects(malformed.request("/v1/apps"), { message: "Invalid or oversized App Store Connect response." });
});

test("only GET retries: ambiguous mutations are left for reconciliation", async () => {
  for (const method of ["GET", "POST", "PATCH"]) {
    let calls = 0;
    const api = appleClient({ ...credentials, wait: async () => {}, fetchImpl: async () => { calls++; return new Response("secret", { status: 503 }); } });
    await assert.rejects(api.request("/v1/apps", method));
    assert.equal(calls, method === "GET" ? 3 : 1);
  }
});

test("workflow keeps signing/API secrets in production and only uploads and verifies builds without auto-submitting", () => {
  const workflow = readFileSync(new URL("../.github/workflows/ios-testflight.yml", import.meta.url), "utf8");
  assert.match(workflow, /workflow_call:/);
  assert.doesNotMatch(workflow, /pull_request_target|workflow_dispatch:|upload-artifact|ASC_REVIEW_NOTES/);
  assert.match(workflow, /environment: production/);
  assert.match(workflow, /github.event.repository.private && vars.XMATRIX_RUNNER_FLEET/);
  assert.match(workflow, /node scripts\/check-release-version.mjs/);
  assert.match(workflow, /IOS_BUILD_NUMBER: \$\{\{ github.run_id \}\}/);
  assert.match(workflow, /node scripts\/ios-app-store.mjs verify-upload/);
  assert.doesNotMatch(workflow, /node scripts\/ios-app-store.mjs submit/);
  assert.match(workflow, /Remove temporary Apple API key\n\s+if: always\(\)/);
  const upload = readFileSync(new URL("./ios-testflight.sh", import.meta.url), "utf8");
  assert.match(upload, /export API_PRIVATE_KEYS_DIR=/);
  assert.doesNotMatch(upload, /\$HOME\/\.appstoreconnect/);
});

test("response and pagination sizes are bounded", async () => {
  const large = appleClient({ ...credentials, fetchImpl: async () => new Response("x".repeat(4 * 1024 * 1024 + 1)) });
  await assert.rejects(large.request("/v1/apps"), /oversized/);
  let calls = 0;
  const pages = appleClient({ ...credentials, fetchImpl: async () => { calls++; return new Response(JSON.stringify({ data: [], links: { next: "/v1/apps?cursor=next" } })); } });
  await assert.rejects(pages.list("/v1/apps"), /pagination limit/);
  assert.equal(calls, 10);
});

test("a beta ships only a build Apple processed as VALID, attaches it to the manual internal TestFlight group, and never touches App Review", async () => {
  const beta = { release: "1.0.200-beta.3", appId: "app", buildNumber: "12345", waitFor: async () => {}, attempts: 2 };
  const valid = fixture();
  assert.deepEqual(await releaseToApple(valid.api, beta), {
    outcome: "testflight-only",
    version: "1.0.200",
    buildNumber: "12345",
    betaGroup: "LambdaLabs",
  });
  assert.deepEqual(valid.writes, [
    { path: "/v1/betaGroups/group-beta/relationships/builds", method: "POST", data: [{ type: "builds", id: "exact-build" }] },
  ]);
  for (const [build, failure] of [
    [{ processingState: "INVALID" }, /expired or invalid/u],
    [{ processingState: "FAILED" }, /expired or invalid/u],
    [{ expired: true }, /expired or invalid/u],
    [{ processingState: "PROCESSING" }, /processing timed out/u],
  ]) {
    const { api, writes } = fixture({ build });
    await assert.rejects(releaseToApple(api, beta), failure, JSON.stringify(build));
    assert.deepEqual(writes, [], JSON.stringify(build));
  }
  const missing = fixture({ builds: [] });
  await assert.rejects(releaseToApple(missing.api, beta), /processing timed out/u);

  const missingGroup = fixture({ betaGroups: [] });
  await assert.rejects(releaseToApple(missingGroup.api, beta), /Unable to find manual internal TestFlight beta group/u);
  assert.deepEqual(missingGroup.writes, []);

  const leakingGroup = fixture({
    betaGroups: [{ id: "group-all", attributes: { name: "LambdaLabs", isInternalGroup: true, hasAccessToAllBuilds: true } }],
  });
  await assert.rejects(releaseToApple(leakingGroup.api, beta), /hasAccessToAllBuilds/u);
  assert.deepEqual(leakingGroup.writes, []);
});

test("a stable verifies the exact VALID build, blocks leaking TestFlight auto-distribution groups, and hands off App Store review to xMatrix without CI writes", async () => {
  const valid = fixture();
  assert.deepEqual(
    await releaseToApple(valid.api, { release: "1.0.200", appId: "app", buildNumber: "12345", waitFor: async () => {}, attempts: 2 }),
    { outcome: "awaiting-xmatrix-review", version: "1.0.200", buildNumber: "12345", releaseType: "AFTER_APPROVAL" },
  );
  assert.deepEqual(valid.writes, []);

  const manual = fixture();
  assert.deepEqual(
    await releaseToApple(manual.api, { release: "1.0.200", appId: "app", buildNumber: "12345", releaseType: "MANUAL", waitFor: async () => {}, attempts: 2 }),
    { outcome: "awaiting-xmatrix-review", version: "1.0.200", buildNumber: "12345", releaseType: "MANUAL" },
  );
  assert.deepEqual(manual.writes, []);

  const leakingStable = fixture({
    betaGroups: [{ id: "group-all", attributes: { name: "LambdaLabs", isInternalGroup: true, hasAccessToAllBuilds: true } }],
  });
  await assert.rejects(
    releaseToApple(leakingStable.api, { release: "1.0.200", appId: "app", buildNumber: "12345", waitFor: async () => {}, attempts: 2 }),
    /hasAccessToAllBuilds/u,
  );
  assert.deepEqual(leakingStable.writes, []);

  await assert.rejects(
    releaseToApple(valid.api, { release: "1.0.200", appId: "app", buildNumber: "12345", releaseType: "SCHEDULED", waitFor: async () => {}, attempts: 2 }),
    /Invalid App Store releaseType/u,
  );
});
