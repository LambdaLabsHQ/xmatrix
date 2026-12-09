import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { appleClient, appleToken, AppleApiError } from "./app-store-connect.mjs";
import { findBuild, releaseToApple, submitRelease, validateMetadata } from "./ios-app-store.mjs";

const metadata = JSON.parse(readFileSync(new URL("../apps/ios/app-store/metadata.json", import.meta.url), "utf8"));
const args = { appId: "app", version: "1.0.200", buildNumber: "12345", metadata, waitFor: async () => {}, attempts: 2 };
const key = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const credentials = { keyId: "TESTKEY", issuerId: "test-issuer", privateKey: key.privateKey };

function fixture(options = {}) {
  const writes = [];
  const build = { id: "exact-build", attributes: { version: "12345", processingState: "VALID", expired: false, ...options.build } };
  const version = { id: "version", attributes: { versionString: "1.0.199", appVersionState: "PREPARE_FOR_SUBMISSION", ...options.version }, relationships: { build: { data: { id: options.boundBuild ?? "exact-build" } } } };
  const review = { id: "private-review", attributes: { contactFirstName: "Review", contactLastName: "Contact", contactEmail: "review@example.invalid", contactPhone: "+10000000000", demoAccountRequired: true, demoAccountName: "synthetic-user", demoAccountPassword: "SENSITIVE_TEST_SENTINEL", notes: "Private review access instructions", ...options.review } };
  let submission = options.submission;
  let selected = false;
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
      if (url.pathname === "/v1/apps/app/appStoreVersions") return options.versions ?? [version];
      if (url.pathname === "/v1/reviewSubmissions") return submission ? [submission] : [];
      if (url.pathname.endsWith("/items")) {
        // Apple's default document omits relationship linkage. Its include
        // request projects only the named related resources into each item.
        const included = (url.searchParams.get("include") ?? "").split(",");
        return submission?.attributes.state === "COMPLETE" ? [] : (options.items ?? []).map(item => ({ ...item,
          relationships: Object.fromEntries(Object.entries(item.relationships ?? {}).filter(([key]) => included.includes(key))) }));
      }
      if (url.pathname === "/v1/apps/app/subscriptionGroups") return [{ type: "subscriptionGroups", id: "group" }];
      if (url.pathname === "/v1/apps/app/inAppPurchasesV2") return [{ type: "inAppPurchases", id: "purchase" }];
      if (url.pathname.endsWith("/appStoreVersionLocalizations")) return [{ id: "en", attributes: { locale: "en-US" } }, { id: "fr", attributes: { locale: "fr-FR" } }];
      throw new Error(`Unexpected list ${path}`);
    },
    async request(path, method = "GET", data) {
      if (method !== "GET") writes.push({ path, method, data });
      const product = new URL(path, "https://api.appstoreconnect.apple.com").pathname;
      const parents = {
        "/v1/subscriptionVersions/monthly-version": ["subscriptionVersions", "monthly-version", "subscription", "subscriptions", "monthly"],
        "/v1/subscriptions/monthly": ["subscriptions", "monthly", "group", "subscriptionGroups", options.productGroup ?? "group"],
        "/v1/subscriptionGroupVersions/group-version": ["subscriptionGroupVersions", "group-version", "subscriptionGroup", "subscriptionGroups", "group"],
        "/v1/inAppPurchaseVersions/purchase-version": ["inAppPurchaseVersions", "purchase-version", "inAppPurchase", "inAppPurchases", options.purchaseParent ?? "purchase"],
      };
      if (parents[product]) {
        const [type, id, key, parentType, parentId] = parents[product];
        return { data: { type, id, relationships: { [key]: { data: { type: parentType, id: parentId } } } } };
      }
      if (path.endsWith("/appStoreReviewDetail")) return { data: review };
      if (path === "/v1/appStoreVersions/version" && method === "PATCH") {
        assert.equal(data.relationships.build.data.id, "exact-build"); assert.equal(data.attributes.releaseType, options.expectedReleaseType ?? "AFTER_APPROVAL"); selected = true; return { data: version };
      }
      if (path.endsWith("/relationships/build")) {
        assert.ok(selected); return { data: { id: options.readbackBuild ?? "exact-build" } };
      }
      if (path === "/v1/reviewSubmissions" && method === "POST") {
        submission = { id: "submission", attributes: { state: "READY_FOR_REVIEW" } }; return { data: submission };
      }
      if (path === "/v1/reviewSubmissions/submission" && method === "PATCH" && data.attributes.canceled) {
        submission.attributes.state = options.cancelState ?? "COMPLETE"; version.attributes.appVersionState = "DEVELOPER_REJECTED";
      } else if (path === "/v1/reviewSubmissions/submission" && method === "PATCH") {
        assert.deepEqual(data.attributes, { submitted: true }); submission.attributes.state = options.receiptState ?? "WAITING_FOR_REVIEW";
      }
      if (path === "/v1/reviewSubmissions/submission" && method === "GET") return { data: submission };
      return { data: { id: "saved" } };
    },
  };
  return { api, writes };
}

test("public metadata has only publishable fields and respects Apple limits", () => {
  assert.equal(validateMetadata(metadata), metadata);
  assert.throws(() => validateMetadata({ ...metadata, demoAccountPassword: "SENSITIVE_TEST_SENTINEL" }), /schema/);
  assert.throws(() => validateMetadata({ ...metadata, localizations: [{ ...metadata.localizations[0], description: "x".repeat(4001) }] }), /description/);
  assert.throws(() => validateMetadata({ ...metadata, localizations: [{ ...metadata.localizations[0], supportUrl: "https://other.invalid" }] }), /URL/);
  for (const link of ["https://www.apple.com/legal/internet-services/itunes/dev/stdeula/", "https://xmatrix.sh/privacy"]) {
    const description = metadata.localizations[0].description.split(link).join("");
    assert.throws(() => validateMetadata({ ...metadata, localizations: [{ ...metadata.localizations[0], description }] }), /must link/);
  }
  assert.throws(
    () => validateMetadata({ ...metadata, localizations: [{ ...metadata.localizations[0], description: `${metadata.localizations[0].description}\nWorks on Android.` }] }),
    /Guideline 2\.3\.10/,
  );
  assert.throws(
    () => validateMetadata({ ...metadata, localizations: [{ ...metadata.localizations[0], promotionalText: "Available on Google Play." }] }),
    /Guideline 2\.3\.10/,
  );
});

test("submits exact build, preserves private review fields and unrelated localizations", async () => {
  const { api, writes } = fixture();
  const result = await submitRelease(api, { ...args, privateNotes: "SENSITIVE_TEST_SENTINEL" });
  assert.deepEqual(result, { outcome: "submitted", version: "1.0.200", buildNumber: "12345", state: "WAITING_FOR_REVIEW" });
  assert.equal(JSON.stringify(result).includes("SENSITIVE"), false);
  assert.equal(writes.some((row) => row.path.endsWith("/fr")), false);
  const reviewWrite = writes.find((row) => row.path.startsWith("/v1/appStoreReviewDetails/"));
  assert.deepEqual(Object.keys(reviewWrite.data.attributes), ["notes"]);
  assert.ok(reviewWrite.data.attributes.notes.includes("1.0.200 (12345)"));
  assert.ok(reviewWrite.data.attributes.notes.includes("Terms of Use (EULA)"));
  assert.ok(reviewWrite.data.attributes.notes.includes("https://xmatrix.sh/privacy"));
  assert.equal(writes.some((row) => row.method === "DELETE"), false);
  assert.equal(writes.some((row) => row.data?.attributes?.canceled), false);
});

test("stable What's New uses the authored public notes and preserves private review details", async () => {
  const draft = { id: "version", attributes: { versionString: "1.0.199", appVersionState: "PREPARE_FOR_SUBMISSION" } };
  const { api, writes } = fixture({ versions: [draft, { id: "on-sale", attributes: { versionString: "1.0.198", appVersionState: "READY_FOR_SALE" } }] });
  const notes = "Read what changed.\n\nFull release notes: https://xmatrix.sh/releases/1.0.200";
  await releaseToApple(api, { ...args, release: "1.0.200", releaseNotes: notes, privateNotes: "SENSITIVE_TEST_SENTINEL" });
  const localization = writes.find((row) => row.path.startsWith("/v1/appStoreVersionLocalizations/") && row.method === "PATCH");
  assert.equal(localization.data.attributes.whatsNew, notes);
  assert.equal(JSON.stringify(localization).includes("SENSITIVE"), false);
  await assert.rejects(submitRelease(fixture().api, { ...args, releaseNotes: "x".repeat(4001) }), /4,000/u);
  await assert.rejects(submitRelease(fixture().api, { ...args, releaseNotes: "iOS\n\n- Better performance.\n\nAndroid\n\n- Smaller APK." }), /Guideline 2\.3\.10/u);
});

test("rerun verifies same submitted version's build and does no writes", async () => {
  const { api, writes } = fixture({ version: { versionString: "1.0.200", appVersionState: "WAITING_FOR_REVIEW" } });
  assert.equal((await submitRelease(api, args)).outcome, "already-submitted");
  assert.deepEqual(writes, []);
  const wrong = fixture({ version: { versionString: "1.0.200", appVersionState: "IN_REVIEW" }, boundBuild: "other" });
  await assert.rejects(submitRelease(wrong.api, args), /different build/);
  assert.deepEqual(wrong.writes, []);
});

test("an app's first version omits What's New, which Apple refuses before anything is on sale", async () => {
  const { api, writes } = fixture();
  await releaseToApple(api, { ...args, release: "1.0.200", releaseNotes: "Read what changed." });
  const localization = writes.find((row) => row.path.startsWith("/v1/appStoreVersionLocalizations/") && row.method === "PATCH");
  assert.equal("whatsNew" in localization.data.attributes, false);
});

test("an older version still queued for App Review is withdrawn and this release takes its place", async () => {
  const { api, writes } = fixture({ version: { appVersionState: "WAITING_FOR_REVIEW" },
    submission: { id: "submission", attributes: { state: "WAITING_FOR_REVIEW" } },
    items: [{ relationships: { appStoreVersion: { data: { type: "appStoreVersions", id: "version" } } } },
      { relationships: { subscriptionGroupVersion: { data: { type: "subscriptionGroupVersions", id: "group-version" } } } },
      { relationships: { subscriptionVersion: { data: { type: "subscriptionVersions", id: "monthly-version" } } } },
      { relationships: { inAppPurchaseVersion: { data: { type: "inAppPurchaseVersions", id: "purchase-version" } } } }] });
  assert.deepEqual(await submitRelease(api, args),
    { outcome: "submitted", version: "1.0.200", buildNumber: "12345", state: "WAITING_FOR_REVIEW", replaced: "1.0.199" });
  assert.deepEqual(writes[0].data.attributes, { canceled: true });
  const renamed = writes.find((row) => row.path === "/v1/appStoreVersions/version");
  assert.equal(renamed.data.attributes.versionString, "1.0.200");
  const added = writes.filter((row) => row.path === "/v1/reviewSubmissionItems").map((row) => row.data.relationships);
  for (const item of added) assert.equal(item.reviewSubmission.data.id, "submission");
  assert.deepEqual(added.map((item) => Object.fromEntries(Object.entries(item).filter(([key]) => key !== "reviewSubmission"))), [
    { appStoreVersion: { data: { type: "appStoreVersions", id: "version" } } },
    { subscriptionGroupVersion: { data: { type: "subscriptionGroupVersions", id: "group-version" } } },
    { subscriptionVersion: { data: { type: "subscriptionVersions", id: "monthly-version" } } },
    { inAppPurchaseVersion: { data: { type: "inAppPurchaseVersions", id: "purchase-version" } } },
  ]);
  const submitted = writes.findIndex((row) => row.data?.attributes?.submitted);
  assert.ok(submitted > writes.findLastIndex((row) => row.path === "/v1/reviewSubmissionItems"));

  const slow = fixture({ version: { appVersionState: "WAITING_FOR_REVIEW" },
    submission: { id: "submission", attributes: { state: "WAITING_FOR_REVIEW" } }, cancelState: "CANCELING" });
  await assert.rejects(submitRelease(slow.api, args), /not finished withdrawing/u);
  assert.equal(slow.writes.some((row) => row.data?.attributes?.submitted), false);
});

test("a version Apple is reviewing or approved stays untouched; a rejected draft is refreshed without resolving issues", async () => {
  for (const versionState of ["IN_REVIEW", "PENDING_DEVELOPER_RELEASE"]) {
    const { api, writes } = fixture({ version: { appVersionState: versionState } });
    assert.equal((await submitRelease(api, args)).outcome, "deferred-existing-review");
    assert.deepEqual(writes, []);
  }
  const { api, writes } = fixture({ version: { appVersionState: "REJECTED" }, submission: { id: "submission", attributes: { state: "UNRESOLVED_ISSUES" } }, items: [{ relationships: { appStoreVersion: { data: { type: "appStoreVersions", id: "version" } } } }] });
  assert.equal((await submitRelease(api, args)).outcome, "deferred-review-response-required");
  assert.ok(writes.some((row) => row.path === "/v1/appStoreVersions/version"));
  assert.equal(writes.some((row) => row.path.startsWith("/v1/reviewSubmission")), false);
});

// This guards the release/provider boundary: a legitimate multi-item rejection
// must refresh the exact build, while a foreign product must block all writes.
test("retains app-owned review products and rejects foreign or ambiguous items before any mutation", async () => {
  const item = (key, type, id) => ({ relationships: { [key]: { data: { type, id } } } });
  const items = [item("appStoreVersion", "appStoreVersions", "version"),
    item("subscriptionGroupVersion", "subscriptionGroupVersions", "group-version"),
    item("subscriptionVersion", "subscriptionVersions", "monthly-version"),
    item("inAppPurchaseVersion", "inAppPurchaseVersions", "purchase-version")];
  const submission = { id: "submission", attributes: { state: "UNRESOLVED_ISSUES" } };
  const valid = fixture({ version: { appVersionState: "REJECTED" }, submission, items });
  assert.equal((await submitRelease(valid.api, args)).outcome, "deferred-review-response-required");
  assert.ok(valid.writes.some(row => row.path === "/v1/appStoreVersions/version"));
  assert.equal(valid.writes.some(row => row.path.startsWith("/v1/reviewSubmission")), false);
  for (const options of [{ productGroup: "foreign" }, { purchaseParent: "foreign" },
    { items: [...items, items[1]] }, { items: [...items, item("appEvent", "appEvents", "foreign")] },
    { items: [item("subscriptionVersion", "appStoreVersions", "monthly-version")] }]) {
    for (const queued of [false, true]) {
      const blocked = fixture({ items, ...options,
        version: { appVersionState: queued ? "WAITING_FOR_REVIEW" : "REJECTED" },
        submission: { id: "submission", attributes: { state: queued ? "WAITING_FOR_REVIEW" : "UNRESOLVED_ISSUES" } } });
      await assert.rejects(submitRelease(blocked.api, args));
      assert.deepEqual(blocked.writes, [], "ownership must be proven before cancel or metadata update");
    }
  }
  const onlyProducts = fixture({ submission: { id: "submission", attributes: { state: "READY_FOR_REVIEW" } }, items: items.slice(1) });
  assert.equal((await submitRelease(onlyProducts.api, args)).outcome, "submitted");
  assert.deepEqual(onlyProducts.writes.filter(row => row.path === "/v1/reviewSubmissionItems").map(row => row.data.relationships.appStoreVersion.data.id), ["version"]);
});

test("refuses unrelated submission items, downgrades and incomplete review credentials before mutation", async () => {
  for (const options of [
    { submission: { id: "submission", attributes: { state: "READY_FOR_REVIEW" } }, items: [{ relationships: { appStoreVersion: { data: { id: "other" } } } }] },
    { version: { versionString: "2.0.0" } },
    { review: { demoAccountPassword: "" } },
    { review: { contactPhone: "" } },
  ]) {
    const { api, writes } = fixture(options);
    await assert.rejects(submitRelease(api, args));
    assert.deepEqual(writes, []);
  }
});

test("polling is bounded; expired, invalid and ambiguous exact builds fail closed", async () => {
  for (const options of [{ build: { expired: true } }, { build: { processingState: "INVALID" } }, { builds: [{}, {}] }]) {
    const { api, writes } = fixture(options);
    await assert.rejects(findBuild(api, args));
    assert.deepEqual(writes, []);
  }
  const { api, writes } = fixture({ build: { processingState: "PROCESSING" } });
  let waits = 0;
  await assert.rejects(submitRelease(api, { ...args, waitFor: async () => { waits++; } }), /timed out/);
  assert.equal(waits, 1);
  assert.deepEqual(writes, []);
});

test("build readback mismatch never submits and unconfirmed receipt never reports success", async () => {
  const mismatch = fixture({ readbackBuild: "other" });
  await assert.rejects(submitRelease(mismatch.api, args), /binding verification/);
  assert.equal(mismatch.writes.some((row) => row.path === "/v1/reviewSubmissions"), false);
  await assert.rejects(submitRelease(fixture({ receiptState: "READY_FOR_REVIEW" }).api, args), /not yet confirmed/);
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

test("workflow keeps signing/API secrets in production and never uploads private review artifacts", () => {
  const workflow = readFileSync(new URL("../.github/workflows/ios-testflight.yml", import.meta.url), "utf8");
  assert.match(workflow, /workflow_call:/);
  assert.doesNotMatch(workflow, /pull_request_target|workflow_dispatch:|upload-artifact/);
  assert.match(workflow, /environment: production/);
  assert.match(workflow, /github.event.repository.private && vars.XMATRIX_RUNNER_FLEET/);
  assert.match(workflow, /node scripts\/check-release-version.mjs/);
  assert.match(workflow, /IOS_BUILD_NUMBER: \$\{\{ github.run_id \}\}/);
  assert.match(workflow, /node scripts\/ios-app-store.mjs submit/);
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

test("existing private review instructions are preserved when no secret override is supplied", async () => {
  const { api, writes } = fixture();
  await submitRelease(api, args);
  assert.equal(writes.find((row) => row.path.startsWith("/v1/appStoreReviewDetails/")).data.attributes.notes, "Private review access instructions");
});


test("ready submission with the version already attached is resumed without duplicate items", async () => {
  const { api, writes } = fixture({ submission: { id: "submission", attributes: { state: "READY_FOR_REVIEW" } }, items: [{ relationships: { appStoreVersion: { data: { type: "appStoreVersions", id: "version" } } } }] });
  assert.equal((await submitRelease(api, args)).outcome, "submitted");
  assert.equal(writes.some((row) => row.path === "/v1/reviewSubmissionItems" || row.path === "/v1/reviewSubmissions"), false);
});

function newVersionFixture(expectedReleaseType) {
  const fresh = fixture({ version: { appVersionState: "READY_FOR_DISTRIBUTION" } });
  const original = fresh.api.request;
  fresh.api.request = async (path, method = "GET", data) => {
    if (path === "/v1/appStoreVersions" && method === "POST") {
      fresh.writes.push({ path, method, data });
      assert.equal(data.attributes.releaseType, expectedReleaseType);
      return { data: { id: "new-version", attributes: { versionString: "1.0.200" } } };
    }
    if (path === "/v1/appStoreVersions/new-version/appStoreReviewDetail") throw new AppleApiError(404);
    if (path === "/v1/appStoreVersions/new-version/relationships/build") return { data: { id: "exact-build" } };
    return original(path, method, data);
  };
  return fresh;
}

test("new versions inherit only private review fields and release automatically after approval", async () => {
  const { api, writes } = newVersionFixture("AFTER_APPROVAL");
  assert.equal((await submitRelease(api, args)).outcome, "submitted");
  const created = writes.find((row) => row.path === "/v1/appStoreReviewDetails");
  assert.equal(created.data.attributes.demoAccountPassword, "SENSITIVE_TEST_SENTINEL");
  assert.equal(created.data.relationships.appStoreVersion.data.id, "new-version");
});


test("retry after creating a version but before creating review details recovers from the prior version", async () => {
  const draft = { id: "version", attributes: { versionString: "1.0.200", appVersionState: "PREPARE_FOR_SUBMISSION" } };
  const previous = { id: "previous", attributes: { versionString: "1.0.199", appVersionState: "READY_FOR_DISTRIBUTION" } };
  const { api, writes } = fixture({ versions: [draft, previous] });
  const original = api.request;
  api.request = async (path, method = "GET", data) => {
    if (path === "/v1/appStoreVersions/version/appStoreReviewDetail") throw new AppleApiError(404);
    return original(path, method, data);
  };
  assert.equal((await submitRelease(api, args)).outcome, "submitted");
  assert.equal(writes.some((row) => row.path === "/v1/appStoreVersions" && row.method === "POST"), false);
  assert.ok(writes.find((row) => row.path === "/v1/appStoreReviewDetails"));
});

test("a beta ships only a build Apple processed as VALID, and never touches App Review", async () => {
  const beta = { release: "1.0.200-beta.3", appId: "app", buildNumber: "12345", metadata, waitFor: async () => {}, attempts: 2 };
  const valid = fixture();
  assert.deepEqual(await releaseToApple(valid.api, beta), { outcome: "testflight-only", version: "1.0.200", buildNumber: "12345" });
  assert.deepEqual(valid.writes, []);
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
});

test("a stable goes on from its VALID build to App Review under its X.Y.Z", async () => {
  const { api, writes } = fixture();
  const result = await releaseToApple(api, { release: "1.0.200", appId: "app", buildNumber: "12345", metadata,
    waitFor: async () => {}, attempts: 2 });
  assert.equal(result.outcome, "submitted");
  assert.ok(writes.some((write) => write.path === "/v1/reviewSubmissions" && write.method === "POST"));
});

test("coordinated major releases can hold iOS in MANUAL release mode while invalid modes fail closed", async () => {
  const existing = fixture({ expectedReleaseType: "MANUAL" });
  const res = await releaseToApple(existing.api, {
    release: "1.0.200", appId: "app", buildNumber: "12345", metadata, releaseType: "MANUAL",
    waitFor: async () => {}, attempts: 2,
  });
  assert.equal(res.outcome, "submitted");
  const patched = existing.writes.find((row) => row.path.startsWith("/v1/appStoreVersions/") && row.method === "PATCH");
  assert.equal(patched.data.attributes.releaseType, "MANUAL");

  const fresh = newVersionFixture("MANUAL");
  assert.equal((await submitRelease(fresh.api, { ...args, version: "1.0.200", releaseType: "MANUAL" })).outcome, "submitted");

  await assert.rejects(
    submitRelease(existing.api, { ...args, releaseType: "SCHEDULED" }),
    /Invalid App Store releaseType/u,
  );
});
