import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { test } from "node:test";
import { createLocalJWKSet, exportJWK, importPKCS8, SignJWT } from "jose";

import { getAppConnectorProvider } from "../src/app-connectors.ts";
import { GOOGLE_PLAY_ACTIONS as ACTIONS } from "../src/connectors/actions/google-play.ts";
import { decodePlayCsv, parseCsvRows, parseVitalsOptions } from "../src/connectors/actions/google-play-analytics.ts";
import { verifyGooglePlay } from "../src/connectors/google-play-api.ts";
import { exchangeOAuthGrant, oauthAuthorizeUrl, oauthClient, refreshOAuthFields, verifyOAuthState } from "../src/connectors/oauth.ts";
import { acknowledgeGooglePlaySubscription, googlePlayBillingFact, GooglePlayBillingError, googlePlaySubscriptionConfig, retrieveGooglePlaySubscription, subscriptionFact, verifyGooglePlayPush } from "../src/google-play/subscriptions.ts";
import { assertNoSecretLeak, assertStatementContract } from "./support/connector-contract.mjs";
import { stubFetchResponses, withProviderResponses as fetched } from "./support/fetch-responses.mjs";
import { statementParser } from "./support/google-read-grant.mjs";

const company = { CONNECTOR_GOOGLE_CLIENT_ID: "fixture-client.apps.googleusercontent.com", CONNECTOR_GOOGLE_CLIENT_SECRET: "fixture-secret" };
const scope = "https://www.googleapis.com/auth/androidpublisher";
const reporting = "https://www.googleapis.com/auth/playdeveloperreporting";
const storage = "https://www.googleapis.com/auth/devstorage.read_only";
const credentials = { oauthToken: "play-access" };
const statement = statementParser("googleplay", ACTIONS);
const cmd = (action, operation, request = {}) => `@googleplay:${action}:${operation} ${JSON.stringify(request)}`;
const API = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications";
const track = { path: { packageName: "sh.xmatrix.app", editId: "edit-1", track: "internal" }, body: { track: "internal", releases: [{ status: "completed", versionCodes: ["42"] }] } };
const digestOf = (summary) => summary.match(/digest ([a-f0-9]{64})/u)[1];

const { privateKey: rsa, publicKey: rsaPublic } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const saPem = rsa.export({ type: "pkcs8", format: "pem" });
const saJson = JSON.stringify({ client_email: "reports@made-by-robot-xmatrix.iam.gserviceaccount.com", private_key: saPem });

test("Google Play OAuth supports two-scope default, incremental storage scope, desktop return state, and list_apps/verify", async () => {
  const client = oauthClient(company, "googleplay");
  assert.deepEqual(getAppConnectorProvider("googleplay").oauth.scopes, ["openid", "https://www.googleapis.com/auth/userinfo.email", scope, reporting]);
  const accepted = { access_token: "a", refresh_token: "r", token_type: "Bearer", expires_in: 3600, scope: `${scope} ${reporting}` };
  assert.equal((await fetched([{ body: accepted }], () => exchangeOAuthGrant(client, "code", "https://hub.test/cb"))).result.fields.oauthScopes, `${scope} ${reporting}`);
  for (const wrong of [scope, `${scope} ${reporting} ${storage}`, "https://www.googleapis.com/auth/cloud-platform"]) {
    await fetched([{ body: { ...accepted, scope: wrong } }], () => assert.rejects(exchangeOAuthGrant(client, "code", "https://hub.test/cb"), /Google Play Console OAuth grant/u));
  }

  const withStorage = { ...company, CONNECTOR_GOOGLEPLAY_STORAGE_SCOPE: "1" };
  const storageClient = oauthClient(withStorage, "googleplay");
  assert.match(new URL(await oauthAuthorizeUrl(storageClient, { spaceId: "s1", userId: "u1", redirectUri: "https://hub.test/cb" })).searchParams.get("scope"), /devstorage\.read_only/u);
  const full = { ...accepted, scope: `${scope} ${reporting} ${storage}` };
  assert.equal((await fetched([{ body: full }], () => exchangeOAuthGrant(storageClient, "code", "https://hub.test/cb"))).result.fields.oauthScopes, full.scope);
  await fetched([{ body: accepted }], () => assert.rejects(exchangeOAuthGrant(storageClient, "code", "https://hub.test/cb"), /Google Play Console OAuth grant/u));
  assert.equal((await fetched([{ body: { access_token: "a2", token_type: "Bearer", expires_in: 3600, scope: accepted.scope } }], () => refreshOAuthFields(withStorage, "googleplay", { oauthToken: "a", oauthRefreshToken: "r", oauthExpiresAt: "1" }))).result.oauthScopes, accepted.scope);

  // Desktop return flag & explicit storageScope opt-in preserved in signed state.
  const optInUrl = await oauthAuthorizeUrl(oauthClient(company, "googleplay", { storageScope: true }), { spaceId: "s1", userId: "u1", redirectUri: "https://hub.test/cb", storageScope: true, desktop: true });
  const verifiedState = await verifyOAuthState(company, new URL(optInUrl).searchParams.get("state"));
  assert.equal(verifiedState.desktop, true);
  assert.ok(verifiedState.client.manifest.oauth.scopes.includes(storage));

  await fetched([{ body: {} }], () => verifyGooglePlay(credentials));
  await fetched([{ status: 401, body: { error: { status: "UNAUTHENTICATED" } } }], () => assert.rejects(verifyGooglePlay(credentials), (e) => e.fix?.kind === "reconnect"));
  await fetched([{ status: 403, body: { error: { status: "PERMISSION_DENIED", message: "Google Play Developer Reporting API has not been used in project 123456789012" } } }], () => assert.rejects(verifyGooglePlay(credentials), /project 123456789012/u));
  const listed = await fetched([{ body: { apps: [{ name: "apps/sh.xmatrix.app", packageName: "sh.xmatrix.app", displayName: "xMatrix" }], nextPageToken: "next_1" } }], () => ACTIONS.list_apps.execute({ credentials }, statement("@googleplay:list_apps:* next_0")));
  assert.match(listed.result.summary, /next_1[\s\S]*sh\.xmatrix\.app/u);
});

test("Google Play discovery catalog, api_read/plan/write, 404 absence upsert, attached JSON body, and api_upload", async () => {
  assertStatementContract(statement, {
    valid: [
      [cmd("api_read", "users.list", { path: { parent: "developers/123" } }), (v) => assert.equal(typeof v, "object")],
      ["@googleplay:base_plans:sh.xmatrix.app/pro JP", { packageName: "sh.xmatrix.app", productId: "pro", region: "JP" }],
    ],
    invalid: [
      cmd("api_read", "edits.tracks.nothing"), cmd("api_read", "__proto__"),
      cmd("api_read", "edits.tracks.list", { path: { packageName: "../x", editId: "e" } }),
      cmd("api_read", "edits.tracks.list", { path: { packageName: "a.b", editId: "e" }, query: { alt: "media" } }),
      cmd("api_plan", "edits.tracks.update", { ...track, body: { track: "internal", releases: [{ status: "everywhere" }] } }),
      cmd("api_write", "edits.tracks.update", { ...track, digest: "nope" }),
      cmd("api_read", "monetization.subscriptions.get", { path: { packageName: "a.b", productId: "pro" }, query: { fields: "a&alt=media" } }),
      cmd("api_plan", "monetization.subscriptions.delete", { path: { packageName: "a.b", productId: "pro" }, query: { fields: "x" } }),
      "@googleplay:list_apps:sh.xmatrix.app", "@googleplay:base_plans:sh.xmatrix.app",
    ],
  });

  assert.match((await ACTIONS.api_operations.execute({ credentials: {} }, { search: "edits bundles" })).summary, /edits\.bundles\.upload/u);
  assert.match((await ACTIONS.api_schema.execute({ credentials: {} }, { name: "TrackRelease", selector: "properties.status" })).summary, /inProgress/u);
  const batch = await fetched([{ body: { subscriptions: [{ productId: "pro", clientSecret: "hidden" }] } }], () => ACTIONS.api_read.execute({ credentials }, statement(cmd("api_read", "monetization.subscriptions.batchGet", { path: { packageName: "sh.xmatrix.app" }, query: { productIds: ["pro", "max"] } }))));
  assert.equal(batch.calls[0].url, `${API}/sh.xmatrix.app/subscriptions:batchGet?productIds=pro&productIds=max`);
  assertNoSecretLeak(batch.result.summary, ["hidden"]);

  // Digest binding, stale refusal, 404 PUT/allowMissing upsert, and attached JSON file body.
  const before = { track: "internal", releases: [] };
  const plan = await fetched([{ body: before }], () => ACTIONS.api_plan.execute({ credentials }, statement(cmd("api_plan", "edits.tracks.update", track))));
  const writeIn = statement(cmd("api_write", "edits.tracks.update", { ...track, digest: digestOf(plan.result.summary) }));
  let grants = 0;
  const written = await fetched([{ body: before }, { body: track.body }], () => ACTIONS.api_write.execute({ credentials, authorizeWrite: async () => { grants++; } }, writeIn));
  assert.deepEqual([grants, written.calls[1].method], [1, "PUT"]);
  await fetched([{ body: { ...before, releases: [{ status: "draft" }] } }], () => assert.rejects(ACTIONS.api_write.execute({ credentials }, writeIn), /resource changed/u));

  const missing = { status: 404, body: { error: { status: "NOT_FOUND", message: "Not found" } } };
  const listing = { path: { packageName: "sh.xmatrix.app", editId: "edit-1", language: "de-DE" }, body: { language: "de-DE", title: "xMatrix", shortDescription: "Notes", fullDescription: "Desc" } };
  const absentPlan = await fetched([missing], () => ACTIONS.api_plan.execute({ credentials }, statement(cmd("api_plan", "edits.listings.update", listing))));
  assert.match(absentPlan.result.summary, /the digest binds its absence/u);
  await fetched([missing, { body: listing.body }], () => ACTIONS.api_write.execute({ credentials }, statement(cmd("api_write", "edits.listings.update", { ...listing, digest: digestOf(absentPlan.result.summary) }))));
  await fetched([missing], () => assert.rejects(ACTIONS.api_plan.execute({ credentials }, statement(cmd("api_plan", "edits.listings.patch", listing))), /404/u));
  const upsert = await fetched([missing], () => ACTIONS.api_plan.execute({ credentials }, statement(cmd("api_plan", "monetization.subscriptions.patch", { path: { packageName: "sh.xmatrix.app", productId: "pro" }, query: { allowMissing: true, updateMask: "listings", "regionsVersion.version": "2025/03" }, body: { packageName: "sh.xmatrix.app", productId: "pro", listings: [{ languageCode: "en-US", title: "Pro", description: "Pro" }] } }))));
  assert.match(upsert.result.summary, /Target does not exist yet/u);

  // Command attachment JSON body & prepare freeze.
  const csv = `Question ID,Response\n${"PSL_DATA_COLLECTION,true\n".repeat(4000)}`;
  const file = { messageId: "m1", attachmentId: "a1", name: "body.json", mimeType: "application/json", size: 100_000, hash: "a".repeat(64), version: 1 };
  const files = (content) => ({ sources: [{ messageId: "m1", attachmentId: "a1" }], inspect: async () => file, read: async () => new TextEncoder().encode(content) });
  const dsReq = { path: { packageName: "sh.xmatrix.app" } };
  const dsPlan = await fetched([], () => ACTIONS.api_plan.execute({ credentials, commandFiles: files(JSON.stringify({ safetyLabels: csv })) }, statement(cmd("api_plan", "applications.dataSafety", dsReq))));
  const dsPrep = await fetched([], () => ACTIONS.api_write.prepare({ credentials, commandFiles: files(JSON.stringify({ safetyLabels: csv })) }, statement(cmd("api_write", "applications.dataSafety", { ...dsReq, digest: digestOf(dsPlan.result.summary) }))));
  const dsWrite = await fetched([{ body: {} }], () => ACTIONS.api_write.execute({ credentials, commandFiles: { ...files(JSON.stringify({ safetyLabels: csv })), sources: [] } }, dsPrep.result));
  assert.equal(dsWrite.calls[0].body.safetyLabels, csv);

  // Resumable upload session.
  const session = "https://androidpublisher.googleapis.com/resumable/upload/androidpublisher/v3/applications/sh.xmatrix.app/edits/edit-1/bundles?uploadType=resumable&upload_id=ABC";
  const stub = stubFetchResponses([{}], { reply: () => new Response("", { status: 200, headers: { location: session } }) });
  try {
    const up = await ACTIONS.api_upload.execute({ credentials }, statement(cmd("api_upload", "edits.bundles.upload", { path: { packageName: "sh.xmatrix.app", editId: "edit-1" }, size: 1234 })));
    assert.ok(up.summary.includes(session));
    assertNoSecretLeak(up.summary, ["play-access"]);
  } finally { stub.restore(); }
});

test("Google Play tracks, release, quota distinction, base_plan, base_plans, and one_time_product", async () => {
  const summary = { releases: [{ releaseName: "1209", releaseLifecycleState: "RELEASE_LIFECYCLE_STATE_PUBLISHED", activeArtifacts: [{ versionCode: 1209 }] }] };
  const read = await fetched([{ body: {} }, { body: {} }, { body: {} }, { body: summary }, { body: {} }], () => ACTIONS.tracks.execute({ credentials }, statement("@googleplay:tracks:sh.xmatrix.app closed-qa")));
  assert.match(read.result.summary, /no edit opened[\s\S]*1209/u);
  const relIn = statement('@googleplay:release:sh.xmatrix.app {"track":"internal","versionCodes":[42]}');
  const done = await fetched([{ body: { id: "e2" } }, { body: { releases: [{ status: "completed", versionCodes: ["42"] }] } }, { body: { id: "e2" } }], () => ACTIONS.release.execute({ credentials }, relIn));
  assert.deepEqual(done.calls.map((c) => c.method), ["POST", "PUT", "POST"]);
  const failed = await fetched([{ body: { id: "e3" } }, { status: 400, body: { error: { status: "INVALID_ARGUMENT", message: "Version code 42 used." } } }, { body: {} }], () => assert.rejects(ACTIONS.release.execute({ credentials }, relIn), /used/u));
  assert.equal(failed.calls.at(-1).method, "DELETE");

  for (const status of [403, 429]) {
    const quota = { status, body: { error: { status: status === 429 ? "RESOURCE_EXHAUSTED" : "PERMISSION_DENIED", message: "quota exceeded." } } };
    await fetched([quota, quota, quota, quota], () => assert.rejects(ACTIONS.tracks.execute({ credentials }, statement("@googleplay:tracks:sh.xmatrix.app")), (e) => /quota for this call is used up/u.test(e.message) && !/needs this permission/u.test(e.message)));
  }

  const money = (currencyCode, units, nanos) => ({ currencyCode, units, ...(nanos ? { nanos } : {}) });
  const converted = { convertedRegionPrices: { US: { regionCode: "US", price: money("USD", "9", 990000000) }, JP: { regionCode: "JP", price: money("JPY", "1500") } },
    convertedOtherRegionsPrice: { usdPrice: money("USD", "10"), eurPrice: money("EUR", "9") }, regionVersion: { version: "2025/03" } };
  const bpIn = statement('@googleplay:base_plan:sh.xmatrix.app/pro/monthly {"period":"P1M","region":"US","price":{"currencyCode":"USD","units":"10"},"activate":true}');
  const bp = await fetched([{ body: { productId: "pro", basePlans: [{ basePlanId: "annual", state: "ACTIVE" }] } }, { body: converted }, { body: {} }, { body: { basePlans: [{ basePlanId: "monthly", state: "ACTIVE" }] } }],
    () => ACTIONS.base_plan.execute({ credentials, authorizeWrite: async () => {} }, bpIn));
  assert.deepEqual(bp.calls[2].body.basePlans[1].regionalConfigs.map((r) => [r.regionCode, r.price.units]), [["US", "10"], ["JP", "1500"]]);
  assert.match(bp.result.summary, /base plan monthly on pro: P1M, ACTIVE/u);

  const otpIn = statement('@googleplay:one_time_product:com.example.game/remove_ads {"title":"Remove Ads","description":"No ads","region":"US","price":{"currencyCode":"USD","units":"2","nanos":990000000},"activate":true}');
  const otp = await fetched([{ status: 404, body: { error: { status: "NOT_FOUND" } } }, { body: converted }, { body: {} }, { body: { oneTimeProducts: [{ productId: "remove_ads", purchaseOptions: [{ purchaseOptionId: "buy", state: "ACTIVE" }] }] } }],
    () => ACTIONS.one_time_product.execute({ credentials, authorizeWrite: async () => {} }, otpIn));
  assert.match(otp.result.summary, /one-time product remove_ads \(purchase option buy\): ACTIVE/u);

  const regionalConfigs = [...Array.from({ length: 173 }, (_, i) => ({ regionCode: `X${String.fromCharCode(65 + (i % 26))}`, price: { currencyCode: "EUR", units: String(i) } })), { regionCode: "US", price: { currencyCode: "USD", units: "10" } }];
  assert.match((await fetched([{ body: { basePlans: [{ basePlanId: "monthly", state: "DRAFT", autoRenewingBasePlanType: { billingPeriodDuration: "P1M" }, regionalConfigs }] } }], () => ACTIONS.base_plans.execute({ credentials }, statement("@googleplay:base_plans:sh.xmatrix.app/pro")))).result.summary, /"regions": 174/u);
});

test("Google Play analytics: vitals, error_issues, anomalies, reviews, voided_purchases, and store_reports CSV", async () => {
  assert.deepEqual(parseVitalsOptions("metric=crash days=14 by=version"), { metric: "crash", days: 14, by: "versionCode" });
  for (const bad of ["metric=bogus", "days=0", "days=31", "metric=overview by=version"]) assert.equal(typeof parseVitalsOptions(bad), "string");

  const freshness = { freshnessInfo: { freshnesses: [{ aggregationPeriod: "DAILY", latestEndTime: { year: 2026, month: 11, day: 24, timeZone: { id: "America/Los_Angeles" } } }] } };
  const vit = await fetched([{ body: freshness }, { body: { rows: [{ startTime: { year: 2026, month: 11, day: 23 }, dimensions: [{ dimension: "versionCode", int64Value: "1472" }],
    metrics: [{ metric: "crashRate", decimalValue: { value: "0.005" } }, { metric: "userPerceivedCrashRate", decimalValue: { value: "0.002" } }, { metric: "crashRate7dUserWeighted", decimalValue: { value: "0.004" } }, { metric: "distinctUsers", decimalValue: { value: "250" } }] }] } }],
  () => ACTIONS.vitals.execute({ credentials }, statement("@googleplay:vitals:sh.xmatrix.app metric=crash days=7 by=version")));
  assert.match(vit.result.summary, /2026-11-23\t1472\t0\.50%\t0\.20%\t0\.40%\t250/u);

  const overview = await fetched([
    { body: freshness }, { body: freshness }, { body: freshness },
    { status: 403, body: { error: { status: "PERMISSION_DENIED", message: "only accessible to games" } } },
    { body: freshness }, { body: { anomalies: [] } }, { body: { rows: [] } }, { body: { rows: [] } }, { body: { rows: [] } }, { body: { rows: [] } },
  ], () => ACTIONS.vitals.execute({ credentials }, statement("@googleplay:vitals:sh.xmatrix.app")));
  assert.match(overview.result.summary, /Slow rendering\t-\t\(games only\)/u);

  assert.match((await fetched([{ body: { errorIssues: [{ type: "CRASH", errorReportCount: "14", distinctUsers: "9", firstAppVersion: { versionCode: "1236" }, lastAppVersion: { versionCode: "1472" }, cause: "NPE", location: "Main.java:1" }] } }], () => ACTIONS.error_issues.execute({ credentials }, statement("@googleplay:error_issues:sh.xmatrix.app days=14 type=crash")))).result.summary, /CRASH\t14\t9/u);
  assert.match((await fetched([{ body: { anomalies: [{ metricSet: "apps/sh.xmatrix.app/crashRateMetricSet", metric: { metric: "crashRate", decimalValue: { value: "0.03" } }, timelineSpec: { startTime: { year: 2026, month: 11, day: 20 }, endTime: { year: 2026, month: 11, day: 24 } }, dimensions: [{ dimension: "versionCode", int64Value: "1472" }] }] } }], () => ACTIONS.anomalies.execute({ credentials }, statement("@googleplay:anomalies:sh.xmatrix.app")))).result.summary, /crashRateMetricSet/u);
  const revs = await fetched([{ body: { reviews: [{ reviewId: "r-1", authorName: "Alice", comments: [{ userComment: { starRating: 5, text: "Great", appVersionName: "4.6", lastModified: { seconds: "1795400000" } } }] },
    { reviewId: "r-2", authorName: "Bob", comments: [{ userComment: { starRating: 3, text: "OK", appVersionName: "4.6", lastModified: { seconds: "1795400000" } } }, { developerComment: { text: "Thanks" } }] }] } }],
  () => ACTIONS.reviews.execute({ credentials }, statement("@googleplay:reviews:sh.xmatrix.app unanswered limit=10")));
  assert.match(revs.result.summary, /r-1\t5★/u);
  assert.doesNotMatch(revs.result.summary, /r-2\t3★/u);
  assert.match((await fetched([{ body: { voidedPurchases: [{ orderId: "GPA.1234", purchaseTimeMillis: "1795300000000", voidedTimeMillis: "1795400000000", voidedSource: 0, voidedReason: 1 }] } }], () => ACTIONS.voided_purchases.execute({ credentials }, statement("@googleplay:voided_purchases:sh.xmatrix.app days=28")))).result.summary, /GPA\.1234[\s\S]*user\tremorse/u);

  // Store reports UTF-16LE CSV + OAuth/service account fallback.
  const csv = 'Date,Package Name,Daily Device Installs,Daily Device Uninstalls\r\n2026-11-23,sh.xmatrix.app,42,3\r\n2026-11-24,sh.xmatrix.app,"18",1\r\n';
  const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(csv, "utf16le")]);
  assert.equal(decodePlayCsv(utf16), csv);
  assert.equal(parseCsvRows(csv).length, 3);
  await assert.rejects(ACTIONS.store_reports.execute({ credentials }, statement("@googleplay:store_reports:sh.xmatrix.app")), (e) => e.status === 503 && e.fix === undefined);
  await assert.rejects(ACTIONS.store_reports.execute({ credentials: { ...credentials, oauthScopes: `${scope} ${reporting}` }, googlePlayStorageScope: true }, statement("@googleplay:store_reports:sh.xmatrix.app")), (e) => e.fix?.kind === "reconnect");
  await assert.rejects(ACTIONS.store_reports.execute({ credentials, googlePlayStorageScope: true }, statement("@googleplay:store_reports:sh.xmatrix.app")), (e) => e.fix?.field === "reportsBucket");

  const saved = [];
  const orig = globalThis.fetch;
  let oauthStatus = 200;
  globalThis.fetch = async (url, init = {}) => {
    const h = new Headers(init.headers);
    if (String(url).startsWith("https://oauth2.googleapis.com/token")) return Response.json({ access_token: "gcs-token", expires_in: 300, token_type: "Bearer" });
    if (h.get("authorization") === "Bearer play-access" && oauthStatus !== 200) return Response.json({ error: { code: oauthStatus } }, { status: oauthStatus });
    return new Response(utf16, { status: 200, headers: { "content-type": "text/csv" } });
  };
  try {
    const oauthRes = await ACTIONS.store_reports.execute({ credentials: { ...credentials, oauthScopes: `${scope} ${storage}` }, saveCredentials: async (f) => { saved.push(f); } }, statement("@googleplay:store_reports:sh.xmatrix.app kind=installs month=202611 bucket=pubsite_prod_rev_1234567890"));
    assert.deepEqual(saved, [{ reportsBucket: "pubsite_prod_rev_1234567890" }]);
    assert.match(oauthRes.summary, /Daily Device Installs: 60/u);
    oauthStatus = 403;
    await assert.rejects(ACTIONS.store_reports.execute({ credentials, googlePlayStorageScope: true }, statement("@googleplay:store_reports:sh.xmatrix.app kind=installs month=202611 bucket=pubsite_prod_rev_1234567890")), (e) => e.fix?.kind === "reconnect");
    const saRes = await ACTIONS.store_reports.execute({ credentials: { ...credentials, reportsServiceAccount: saJson } }, statement("@googleplay:store_reports:sh.xmatrix.app kind=installs month=202611 bucket=pubsite_prod_rev_1234567890"));
    assert.match(saRes.summary, /2026-11-24\t18\t1/u);
  } finally { globalThis.fetch = orig; }
});

test("Google Play billing subscriptions: config, state mapping, service-account retrieval/ack, and OIDC push verification", async () => {
  const config = { serviceAccountEmail: "play-api@xmatrix-test.iam.gserviceaccount.com", privateKey: saPem, subscriptionId: "pro",
    monthlyBasePlanId: "monthly", annualBasePlanId: "annual", pushAudience: "https://xmatrix-hub.example/api/billing/google-play/notifications",
    pushServiceAccountEmail: "play-push@xmatrix-test.iam.gserviceaccount.com", testSpaceIds: ["test-space"] };
  assert.deepEqual(googlePlaySubscriptionConfig(JSON.stringify(config)), config);
  for (const bad of [undefined, "private sentinel", JSON.stringify({ ...config, privateKey: "private sentinel" }), JSON.stringify({ ...config, annualBasePlanId: "monthly" }), JSON.stringify({ ...config, serviceAccountEmail: "a@gmail.com" })]) {
    assert.throws(() => googlePlaySubscriptionConfig(bad), (e) => e instanceof GooglePlayBillingError && !e.message.includes("sentinel"));
  }

  const accountToken = "00000000-0000-4000-8000-000000000002";
  const purchaseToken = "opaque-play-purchase-token.AO-J1Oz_example_0123456789";
  const now = Date.now();
  const purchase = (changes = {}, item = {}) => ({ subscriptionState: "SUBSCRIPTION_STATE_ACTIVE", acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
    externalAccountIdentifiers: { obfuscatedExternalAccountId: accountToken },
    lineItems: [{ productId: "pro", expiryTime: new Date(now + 3600_000).toISOString(), autoRenewingPlan: { autoRenewEnabled: true }, offerDetails: { basePlanId: "monthly" }, ...item }], ...changes });

  const verified = await subscriptionFact(config, purchaseToken, purchase(), now);
  const fact = googlePlayBillingFact(verified, { spaceId: "space", ownerUserId: "owner" });
  assert.deepEqual([fact.billingProvider, fact.quantity, fact.status], ["google", 1, "active"]);
  assert.ok(!fact.id.includes(purchaseToken));
  assert.throws(() => googlePlayBillingFact(verified, { spaceId: "space", ownerUserId: "owner", accountDeleted: true }), GooglePlayBillingError);

  const mapState = async (state, item) => (googlePlayBillingFact(await subscriptionFact(config, purchaseToken, purchase({ subscriptionState: state }, item), now), { spaceId: "s", ownerUserId: "o" })).status;
  assert.equal(await mapState("SUBSCRIPTION_STATE_CANCELED", { autoRenewingPlan: { autoRenewEnabled: false } }), "active");
  assert.equal(await mapState("SUBSCRIPTION_STATE_IN_GRACE_PERIOD"), "active");
  assert.equal(await mapState("SUBSCRIPTION_STATE_ON_HOLD"), "unpaid");
  assert.equal(await mapState("SUBSCRIPTION_STATE_PAUSED"), "paused");
  assert.equal(await mapState("SUBSCRIPTION_STATE_EXPIRED"), "canceled");
  assert.equal(await mapState("SUBSCRIPTION_STATE_PENDING", { expiryTime: undefined }), "incomplete");
  assert.equal(await mapState("SUBSCRIPTION_STATE_ACTIVE", { expiryTime: new Date(now - 1).toISOString() }), "canceled");
  assert.equal((await subscriptionFact(config, purchaseToken, purchase({ testPurchase: {} }), now)).environment, "Test");
  for (const [changes, item] of [[{}, { productId: "other" }], [{}, { offerDetails: { basePlanId: "weekly" } }], [{ externalAccountIdentifiers: {} }, {}], [{ lineItems: [] }, {}]]) {
    await assert.rejects(subscriptionFact(config, purchaseToken, purchase(changes, item), now), GooglePlayBillingError);
  }

  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url) === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "access" });
    return String(url).endsWith(":acknowledge") ? new Response(null, { status: 200 }) : Response.json(purchase());
  };
  assert.equal((await retrieveGooglePlaySubscription(config, purchaseToken, fetchImpl)).active, true);
  await acknowledgeGooglePlaySubscription(config, purchaseToken, fetchImpl);
  await assert.rejects(retrieveGooglePlaySubscription(config, "../escape", fetchImpl), GooglePlayBillingError);
  assert.equal((await retrieveGooglePlaySubscription(config, purchaseToken, async (u) => String(u).includes("oauth2") ? Response.json({ access_token: "a" }) : new Response("busy", { status: 503 })).catch((e) => e)).retryable, true);
  assert.equal((await retrieveGooglePlaySubscription(config, purchaseToken, async (u) => String(u).includes("oauth2") ? Response.json({ access_token: "a" }) : new Response("gone", { status: 410 })).catch((e) => e)).retryable, false);

  const jwk = { ...(await exportJWK(rsaPublic)), kid: "k1", alg: "RS256" };
  const keys = createLocalJWKSet({ keys: [jwk] });
  const signer = await importPKCS8(saPem, "RS256");
  const sign = (claims, aud = config.pushAudience) => new SignJWT(claims).setProtectedHeader({ alg: "RS256", kid: "k1" }).setIssuer("https://accounts.google.com").setAudience(aud).setIssuedAt().setExpirationTime("5m").sign(signer);
  const envNote = (note) => ({ message: { data: Buffer.from(JSON.stringify(note)).toString("base64"), messageId: "1" }, subscription: "projects/p/subscriptions/s" });
  const note = { version: "1.0", packageName: "sh.xmatrix.app", eventTimeMillis: String(now), subscriptionNotification: { version: "1.0", notificationType: 4, purchaseToken, subscriptionId: "pro" } };
  const good = `Bearer ${await sign({ email: config.pushServiceAccountEmail, email_verified: true })}`;
  assert.deepEqual(await verifyGooglePlayPush(config, good, envNote(note), keys), { purchaseToken });
  assert.equal(await verifyGooglePlayPush(config, good, envNote({ version: "1.0", packageName: "sh.xmatrix.app", testNotification: { version: "1.0" } }), keys), null);
  await assert.rejects(verifyGooglePlayPush(config, good, envNote({ ...note, packageName: "other.app" }), keys), GooglePlayBillingError);
  for (const bad of [await sign({ email: "other@xmatrix-test.iam.gserviceaccount.com", email_verified: true }), await sign({ email: config.pushServiceAccountEmail, email_verified: false }), await sign({ email: config.pushServiceAccountEmail, email_verified: true }, "https://elsewhere.example")]) {
    await assert.rejects(verifyGooglePlayPush(config, `Bearer ${bad}`, envNote(note), keys), GooglePlayBillingError);
  }
});
