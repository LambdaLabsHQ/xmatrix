import { withProviderResponses as fetched, stubFetchResponses } from "./support/fetch-responses.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { GOOGLE_PLAY_ACTIONS as ACTIONS } from "../src/connectors/actions/google-play.ts";
import { verifyGooglePlay } from "../src/connectors/google-play-api.ts";
import { exchangeOAuthGrant, oauthAuthorizeUrl, oauthClient, refreshOAuthFields, verifyOAuthState } from "../src/connectors/oauth.ts";
import { getAppConnectorProvider } from "../src/app-connectors.ts";
import { statementParser } from "./support/google-read-grant.mjs";

const company = { CONNECTOR_GOOGLE_CLIENT_ID: "fixture-client.apps.googleusercontent.com", CONNECTOR_GOOGLE_CLIENT_SECRET: "fixture-secret" };
const scope = "https://www.googleapis.com/auth/androidpublisher";
const reporting = "https://www.googleapis.com/auth/playdeveloperreporting";
const storage = "https://www.googleapis.com/auth/devstorage.read_only";
const credentials = { oauthToken: "play-access" };
const statement = statementParser("googleplay", ACTIONS);
const command = (action, operation, request = {}) => `@googleplay:${action}:${operation} ${JSON.stringify(request)}`;
const API = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications";
const track = { path: { packageName: "sh.xmatrix.app", editId: "edit-1", track: "internal" },
  body: { track: "internal", releases: [{ status: "completed", versionCodes: ["42"] }] } };
const digestOf = summary => summary.match(/digest ([a-f0-9]{64})/u)[1];

test("Google Play keeps its own grant for its scopes on the company Google client and supports incremental storage scope", async () => {
  const client = oauthClient(company, "googleplay");
  assert.equal(client.clientId, company.CONNECTOR_GOOGLE_CLIENT_ID);
  assert.deepEqual(getAppConnectorProvider("googleplay").oauth.scopes, ["openid", "https://www.googleapis.com/auth/userinfo.email", scope, reporting]);
  assert.deepEqual(getAppConnectorProvider("googleplay").credentials.filter(field => !field.managed && field.required), []);
  const accepted = { access_token: "a", refresh_token: "r", token_type: "Bearer", expires_in: 3600, scope: `${scope} ${reporting}` };
  const exchanged = await fetched([{ body: accepted }], () => exchangeOAuthGrant(client, "code", "https://hub.test/cb"));
  assert.equal(exchanged.result.fields.oauthToken, "a");
  assert.equal(exchanged.result.fields.oauthScopes, `${scope} ${reporting}`);
  for (const wrong of [scope, `${scope} ${reporting} ${storage}`, `${scope} ${reporting} https://www.googleapis.com/auth/cloud-platform`, "https://www.googleapis.com/auth/cloud-platform"]) {
    await fetched([{ body: { ...accepted, scope: wrong } }], () => assert.rejects(exchangeOAuthGrant(client, "code", "https://hub.test/cb"), /Google Play Console OAuth grant/u));
  }
  await assert.rejects(refreshOAuthFields(company, "googleplay", { oauthToken: "a" }), /complete expiring grant/u);

  // Once Google approves devstorage.read_only, enabling CONNECTOR_GOOGLEPLAY_STORAGE_SCOPE=1 requests all three scopes on new connects
  // while keeping existing two-scope grants refreshable.
  const withStorage = { ...company, CONNECTOR_GOOGLEPLAY_STORAGE_SCOPE: "1" };
  const storageClient = oauthClient(withStorage, "googleplay");
  assert.deepEqual(storageClient.manifest.oauth.scopes, ["openid", "https://www.googleapis.com/auth/userinfo.email", scope, reporting, storage]);
  const authUrl = await oauthAuthorizeUrl(storageClient, { spaceId: "space-1", userId: "user-1", redirectUri: "https://hub.test/cb" });
  assert.match(new URL(authUrl).searchParams.get("scope"), /devstorage\.read_only/u);
  const full = { ...accepted, scope: `${scope} ${reporting} ${storage}` };
  const fullExchanged = await fetched([{ body: full }], () => exchangeOAuthGrant(storageClient, "code", "https://hub.test/cb"));
  assert.equal(fullExchanged.result.fields.oauthScopes, `${scope} ${reporting} ${storage}`);
  // New connect when storage scope is enabled refuses grants missing devstorage.read_only.
  await fetched([{ body: accepted }], () => assert.rejects(exchangeOAuthGrant(storageClient, "code", "https://hub.test/cb"), /Google Play Console OAuth grant/u));
  // Refresh keeps legacy two-scope grants working even when storage scope is enabled on the Hub.
  const refreshedLegacy = await fetched([{ body: { access_token: "a2", token_type: "Bearer", expires_in: 3600, scope: `${scope} ${reporting}` } }],
    () => refreshOAuthFields(withStorage, "googleplay", { oauthToken: "a", oauthRefreshToken: "r", oauthExpiresAt: "1" }));
  assert.equal(refreshedLegacy.result.oauthToken, "a2");
  assert.equal(refreshedLegacy.result.oauthScopes, `${scope} ${reporting}`);
  // Refresh also keeps three-scope grants working even if the flag is off.
  const refreshedFull = await fetched([{ body: { access_token: "a3", token_type: "Bearer", expires_in: 3600, scope: `${scope} ${reporting} ${storage}` } }],
    () => refreshOAuthFields(company, "googleplay", { oauthToken: "a", oauthRefreshToken: "r", oauthExpiresAt: "1" }));
  assert.equal(refreshedFull.result.oauthScopes, `${scope} ${reporting} ${storage}`);
  // Explicit opt-in storageScope requests devstorage.read_only and preserves it through signed OAuth state
  // when the Hub flag is unset (self-hosted clients that are not approved for the scope).
  const optInClient = oauthClient(company, "googleplay", { storageScope: true });
  assert.deepEqual(optInClient.manifest.oauth.scopes, ["openid", "https://www.googleapis.com/auth/userinfo.email", scope, reporting, storage]);
  const optInUrl = await oauthAuthorizeUrl(optInClient, { spaceId: "space-1", userId: "user-1", redirectUri: "https://hub.test/cb", storageScope: true });
  assert.match(new URL(optInUrl).searchParams.get("scope"), /devstorage\.read_only/u);
  const verifiedOptIn = await verifyOAuthState(company, new URL(optInUrl).searchParams.get("state"));
  assert.ok(verifiedOptIn);
  assert.deepEqual(verifiedOptIn.client.manifest.oauth.scopes, ["openid", "https://www.googleapis.com/auth/userinfo.email", scope, reporting, storage]);
  const optInExchanged = await fetched([{ body: full }], () => exchangeOAuthGrant(verifiedOptIn.client, "code", "https://hub.test/cb"));
  assert.equal(optInExchanged.result.fields.oauthScopes, `${scope} ${reporting} ${storage}`);
});

test("Check and list_apps read every app the sign-in can see; nobody types a package to connect", async () => {
  const listed = { apps: [{ name: "apps/sh.xmatrix.app", packageName: "sh.xmatrix.app", displayName: "xMatrix" }], nextPageToken: "next_1" };
  const check = await fetched([{ body: {} }], () => verifyGooglePlay(credentials));
  assert.equal(check.calls[0].url, "https://playdeveloperreporting.googleapis.com/v1beta1/apps:search?pageSize=100");
  assert.equal(check.calls[0].headers.get("authorization"), "Bearer play-access");
  await fetched([{ status: 401, body: { error: { status: "UNAUTHENTICATED" } } }], () => assert.rejects(verifyGooglePlay(credentials), error => error.fix?.kind === "reconnect"));
  await fetched([{ status: 403, body: { error: { status: "PERMISSION_DENIED", message: "Google Play Developer Reporting API has not been used in project 123456789012 before or it is disabled." } } }],
    () => assert.rejects(verifyGooglePlay(credentials), /Google Play Developer Reporting API is not enabled in this Hub's Google Cloud project 123456789012\b.*Check again/u));
  const { result, calls } = await fetched([{ body: listed }], () => ACTIONS.list_apps.execute({ credentials }, statement("@googleplay:list_apps:* next_0")));
  assert.match(calls[0].url, /pageToken=next_0$/u);
  assert.match(result.summary, /1 app this sign-in can see \(more: pass pageToken next_1\)/u);
  assert.match(result.summary, /"packageName": "sh.xmatrix.app"/u);
  assert.equal(typeof statement("@googleplay:list_apps:sh.xmatrix.app"), "string");
});

test("catalog requests are validated against the pinned discovery document before any credential is used", () => {
  for (const bad of [command("api_read", "edits.tracks.nothing"), command("api_read", "__proto__"),
    command("api_read", "edits.tracks.list", { path: { packageName: "../x", editId: "e" } }),
    command("api_read", "edits.tracks.list", { path: { packageName: "a.b" } }),
    command("api_read", "edits.tracks.list", { path: { packageName: "a.b", editId: "e" }, query: { alt: "media" } }),
    command("api_read", "users.list", { path: { parent: "developers/1/../../x" } }),
    command("api_read", "users.list", { path: { parent: "applications/a.b" } }),
    command("api_plan", "edits.tracks.update", { ...track, body: { track: "internal", releases: [{ status: "everywhere" }] } }),
    command("api_plan", "edits.tracks.update", { ...track, body: { ...track.body, extra: true } }),
    command("api_plan", "edits.insert", { path: { packageName: "a.b" }, body: { accessToken: "x" } }),
    command("api_write", "edits.tracks.update", { ...track, digest: "nope" })]) {
    assert.equal(typeof statement(bad), "string", bad);
  }
  assert.equal(typeof statement(command("api_read", "users.list", { path: { parent: "developers/123" } })), "object");
});

test("discovery and reads expose the provider's own operations with repeated query parameters", async () => {
  const found = await ACTIONS.api_operations.execute({ credentials: {} }, { search: "edits bundles" });
  assert.match(found.summary, /edits\.bundles\.upload\tPOST\t.*\tupload/u);
  assert.match((await ACTIONS.api_schema.execute({ credentials: {} }, { name: "TrackRelease", selector: "properties.status" })).summary, /inProgress/u);
  const input = statement(command("api_read", "monetization.subscriptions.batchGet", { path: { packageName: "sh.xmatrix.app" }, query: { productIds: ["pro", "max"] } }));
  const { result, calls } = await fetched([{ body: { subscriptions: [{ productId: "pro", clientSecret: "hidden" }] } }], () => ACTIONS.api_read.execute({ credentials }, input));
  assert.equal(calls[0].url, `${API}/sh.xmatrix.app/subscriptions:batchGet?productIds=pro&productIds=max`);
  assert.match(result.summary, /"productId": "pro"/u);
  assert.doesNotMatch(result.summary, /hidden/u);
  await assert.rejects(ACTIONS.api_read.execute({ credentials }, statement(command("api_read", "edits.tracks.update", track))), /cannot run through api_read/u);
});

test("a write binds the exact request and current resource, and is refused once either changes", async () => {
  const before = { track: "internal", releases: [] };
  const plan = await fetched([{ body: before }], () => ACTIONS.api_plan.execute({ credentials }, statement(command("api_plan", "edits.tracks.update", track))));
  assert.deepEqual(plan.calls.map(call => call.method), ["GET"]);
  const digest = digestOf(plan.result.summary);
  const input = statement(command("api_write", "edits.tracks.update", { ...track, digest }));
  let grants = 0;
  const written = await fetched([{ body: before }, { body: track.body }], () => ACTIONS.api_write.execute({ credentials, authorizeWrite: async () => { grants++; } }, input));
  assert.equal(grants, 1);
  assert.deepEqual(written.calls.map(call => `${call.method} ${call.url}`), [`GET ${API}/sh.xmatrix.app/edits/edit-1/tracks/internal`, `PUT ${API}/sh.xmatrix.app/edits/edit-1/tracks/internal`]);
  assert.deepEqual(written.calls[1].body, track.body);
  const moved = await fetched([{ body: { ...before, releases: [{ status: "draft" }] } }], () =>
    assert.rejects(ACTIONS.api_write.execute({ credentials }, input), /resource changed/u));
  assert.equal(moved.calls.length, 1);
  // A custom method snapshots the resource it acts on; a create has nothing to snapshot.
  const commit = await fetched([{ body: { id: "edit-1" } }], () => ACTIONS.api_plan.execute({ credentials }, statement(command("api_plan", "edits.commit", { path: { packageName: "sh.xmatrix.app", editId: "edit-1" } }))));
  assert.equal(commit.calls[0].url, `${API}/sh.xmatrix.app/edits/edit-1`);
  const create = await fetched([], () => ACTIONS.api_plan.execute({ credentials }, statement(command("api_plan", "edits.insert", { path: { packageName: "sh.xmatrix.app" }, body: {} }))));
  assert.match(create.result.summary, /may duplicate/u);
  await assert.rejects(ACTIONS.api_plan.execute({ credentials }, statement(command("api_plan", "edits.bundles.upload", { path: { packageName: "sh.xmatrix.app", editId: "edit-1" } }))), /use api_upload/u);
});

test("an upload opens a resumable session whose URL alone takes the bytes", async () => {
  const session = "https://androidpublisher.googleapis.com/resumable/upload/androidpublisher/v3/applications/sh.xmatrix.app/edits/edit-1/bundles?uploadType=resumable&upload_id=ABC";
  const stub = stubFetchResponses([{}], { reply: () => new Response("", { status: 200, headers: { location: session } }) });
  try {
    const input = statement(command("api_upload", "edits.bundles.upload", { path: { packageName: "sh.xmatrix.app", editId: "edit-1" }, size: 1234 }));
    const result = await ACTIONS.api_upload.execute({ credentials }, input);
    assert.equal(stub.calls[0].url, `${session.split("?")[0]}?uploadType=resumable`);
    assert.equal(stub.calls[0].headers.get("x-upload-content-length"), "1234");
    assert.equal(stub.calls[0].headers.get("x-upload-content-type"), "application/octet-stream");
    assert.ok(result.summary.includes(session));
    assert.doesNotMatch(result.summary, /play-access/u);
  } finally { stub.restore(); }
  for (const bad of [{ size: 0 }, { size: 1, contentType: "text/html" }]) {
    await assert.rejects(ACTIONS.api_upload.execute({ credentials }, statement(command("api_upload", "edits.bundles.upload", { path: { packageName: "sh.xmatrix.app", editId: "edit-1" }, ...bad }))), /size|contentType/u);
  }
  await assert.rejects(ACTIONS.api_upload.execute({ credentials }, statement(command("api_upload", "edits.get", { path: { packageName: "sh.xmatrix.app", editId: "edit-1" }, size: 1 }))), /does not take a file/u);
});

test("tracks reads without opening an edit; release sets a track and commits, discarding its own edit on failure", async () => {
  // A read never opens an edit: a Google account has one open edit, and a new one deletes somebody's upload.
  const summary = { releases: [{ releaseName: "1209 (4.0.7)", releaseLifecycleState: "RELEASE_LIFECYCLE_STATE_PUBLISHED", activeArtifacts: [{ versionCode: 1209 }] }] };
  const read = await fetched([{ body: {} }, { body: {} }, { body: {} }, { body: summary }, { body: {} }],
    () => ACTIONS.tracks.execute({ credentials }, statement("@googleplay:tracks:sh.xmatrix.app closed-qa")));
  assert.deepEqual(read.calls.map(call => `${call.method} ${call.url.replace(API, "")}`), ["production", "beta", "alpha", "internal", "closed-qa"]
    .map(track => `GET /sh.xmatrix.app/tracks/${track}/releases`));
  assert.match(read.result.summary, /no edit opened[\s\S]*"track": "internal"[\s\S]*"state": "PUBLISHED"[\s\S]*1209/u);
  const own = await fetched([{ body: { tracks: [{ track: "internal", releases: [{ status: "draft", versionCodes: ["7"] }] }] } }],
    () => ACTIONS.tracks.execute({ credentials }, statement("@googleplay:tracks:sh.xmatrix.app/e1")));
  assert.deepEqual(own.calls.map(call => `${call.method} ${call.url.replace(API, "")}`), ["GET /sh.xmatrix.app/edits/e1/tracks"]);
  const release = statement(`@googleplay:release:sh.xmatrix.app {"track":"internal","versionCodes":[42],"releaseNotes":[{"language":"en-US","text":"Fixes"}]}`);
  assert.equal(typeof release, "object");
  const done = await fetched([{ body: { id: "e2" } }, { body: { releases: [{ status: "completed", versionCodes: ["42"] }] } }, { body: { id: "e2" } }],
    () => ACTIONS.release.execute({ credentials }, release));
  assert.deepEqual(done.calls.map(call => `${call.method} ${call.url.replace(API, "")}`),
    ["POST /sh.xmatrix.app/edits", "PUT /sh.xmatrix.app/edits/e2/tracks/internal", "POST /sh.xmatrix.app/edits/e2:commit"]);
  assert.deepEqual(done.calls[1].body.releases[0].versionCodes, ["42"]);
  const failed = await fetched([{ body: { id: "e3" } }, { status: 400, body: { error: { status: "INVALID_ARGUMENT", message: "Version code 42 has already been used." } } }, { body: {} }],
    () => assert.rejects(ACTIONS.release.execute({ credentials }, release), /already been used/u));
  assert.equal(failed.calls.at(-1).method, "DELETE");
  const existing = statement(`@googleplay:release:sh.xmatrix.app/e9 {"track":"beta","versionCodes":["43"],"status":"inProgress","userFraction":0.1,"changesNotSentForReview":true}`);
  const staged = await fetched([{ body: {} }, { body: { id: "e9" } }], () => ACTIONS.release.execute({ credentials }, existing));
  assert.equal(staged.calls[1].url, `${API}/sh.xmatrix.app/edits/e9:commit?changesNotSentForReview=true`);
  for (const bad of ["@googleplay:release:sh.xmatrix.app {}", '@googleplay:release:sh.xmatrix.app {"track":"x","versionCodes":["-1"]}',
    '@googleplay:release:sh.xmatrix.app {"track":"x","versionCodes":["1"],"status":"live"}', "@googleplay:tracks:nopackage", "@googleplay:tracks:a.b/e1 extra", "@googleplay:tracks:a.b ../x"]) {
    assert.equal(typeof statement(bad), "string", bad);
  }
});

test("a connect started in the desktop app is marked for return to it; one started on the web is not", async () => {
  const client = oauthClient(company, "googleplay");
  const input = { spaceId: "space-1", userId: "human-1", redirectUri: "https://hub.test/api/connectors/oauth/callback" };
  const stateOf = async extra => new URL(await oauthAuthorizeUrl(client, { ...input, ...extra })).searchParams.get("state");
  assert.equal((await verifyOAuthState(company, await stateOf({ desktop: true }))).desktop, true);
  assert.equal((await verifyOAuthState(company, await stateOf({}))).desktop, undefined);
});

test("base_plan prices a new plan in every region Google converts to, keeps existing plans and can activate", async () => {
  const money = (currencyCode, units) => ({ currencyCode, units });
  const converted = { convertedRegionPrices: { US: { regionCode: "US", price: { ...money("USD", "9"), nanos: 990000000 } }, JP: { regionCode: "JP", price: money("JPY", "1500") } },
    convertedOtherRegionsPrice: { usdPrice: money("USD", "10"), eurPrice: money("EUR", "9") }, regionVersion: { version: "2025/03" } };
  const existing = { basePlanId: "annual", state: "ACTIVE", autoRenewingBasePlanType: { billingPeriodDuration: "P1Y" } };
  const input = statement('@googleplay:base_plan:sh.xmatrix.app/pro/monthly {"period":"P1M","region":"US","price":{"currencyCode":"USD","units":"10"},"activate":true}');
  let grants = 0;
  const { result, calls } = await fetched([{ body: { productId: "pro", basePlans: [existing] } }, { body: converted }, { body: {} },
    { body: { basePlans: [{ basePlanId: "monthly", state: "ACTIVE" }] } }], () => ACTIONS.base_plan.execute({ credentials, authorizeWrite: async () => { grants++; } }, input));
  assert.equal(grants, 1);
  assert.deepEqual(calls.map(call => call.method), ["GET", "POST", "PATCH", "POST"]);
  assert.match(calls[2].url, /subscriptions\/pro\?updateMask=basePlans&regionsVersion\.version=2025%2F03$/u);
  assert.deepEqual(calls[2].body.basePlans.map(plan => plan.basePlanId), ["annual", "monthly"]);
  assert.equal(calls[2].body.basePlans[0].state, undefined);
  // Google rounds the price's own region to its local pattern (9.99); that region keeps exactly the stated price.
  assert.deepEqual(calls[2].body.basePlans[1].regionalConfigs.map(region => [region.regionCode, region.price.units, region.price.nanos, region.newSubscriberAvailability]),
    [["US", "10", undefined, true], ["JP", "1500", undefined, true]]);
  const elsewhere = statement('@googleplay:base_plan:sh.xmatrix.app/pro/weekly {"period":"P1W","region":"JP","price":{"currencyCode":"USD","units":"10"}}');
  await fetched([{ body: { basePlans: [] } }, { body: converted }], () => assert.rejects(ACTIONS.base_plan.execute({ credentials }, elsewhere), /JP is not a region Google Play sells in with USD/u));
  assert.match(calls[3].url, /basePlans\/monthly:activate$/u);
  assert.match(result.summary, /base plan monthly on pro: P1M, ACTIVE, priced in 2 regions/u);
  const taken = await fetched([{ body: { basePlans: [{ basePlanId: "monthly" }] } }], () => assert.rejects(ACTIONS.base_plan.execute({ credentials }, input), /already has base plan monthly/u));
  assert.equal(taken.calls.length, 1);
  for (const bad of ['@googleplay:base_plan:sh.xmatrix.app/pro {"period":"P1M","region":"US","price":{"currencyCode":"USD","units":"10"}}',
    '@googleplay:base_plan:sh.xmatrix.app/pro/monthly {"period":"monthly","region":"US","price":{"currencyCode":"USD","units":"10"}}',
    '@googleplay:base_plan:sh.xmatrix.app/pro/monthly {"period":"P1M","price":{"currencyCode":"USD","units":"10"}}',
    '@googleplay:base_plan:sh.xmatrix.app/pro/monthly {"period":"P1M","region":"US","price":{"currencyCode":"usd","units":"10"}}',
    '@googleplay:base_plan:sh.xmatrix.app/pro/monthly {"period":"P1M","region":"US","price":{"currencyCode":"USD","units":"10"},"free":true}']) {
    assert.equal(typeof statement(bad), "string", bad);
  }
});

test("one_time_product prices a new product in every region, refuses an existing one and can activate", async () => {
  const money = (currencyCode, units, nanos) => ({ currencyCode, units, ...(nanos ? { nanos } : {}) });
  const converted = { convertedRegionPrices: { US: { regionCode: "US", price: money("USD", "2", 990000000) }, JP: { regionCode: "JP", price: money("JPY", "450") } },
    convertedOtherRegionsPrice: { usdPrice: money("USD", "2", 990000000), eurPrice: money("EUR", "2", 990000000) }, regionVersion: { version: "2025/03" } };
  const input = statement('@googleplay:one_time_product:com.example.game/remove_ads {"title":"Remove Ads","description":"Play without ads","region":"US","price":{"currencyCode":"USD","units":"2","nanos":990000000},"activate":true}');
  let grants = 0;
  const activated = { oneTimeProducts: [{ productId: "remove_ads", purchaseOptions: [{ purchaseOptionId: "buy", state: "ACTIVE" }] }] };
  const { result, calls } = await fetched([{ status: 404, body: { error: { status: "NOT_FOUND", message: "not found" } } }, { body: converted }, { body: {} }, { body: activated }],
    () => ACTIONS.one_time_product.execute({ credentials, authorizeWrite: async () => { grants++; } }, input));
  assert.equal(grants, 1);
  assert.deepEqual(calls.map(call => call.method), ["GET", "POST", "PATCH", "POST"]);
  const saved = new URL(calls[2].url);
  assert.match(saved.pathname, /onetimeproducts\/remove_ads$/u);
  assert.deepEqual(Object.fromEntries(saved.searchParams), { allowMissing: "true", updateMask: "listings,purchaseOptions", "regionsVersion.version": "2025/03" });
  assert.deepEqual(calls[2].body.listings, [{ languageCode: "en-US", title: "Remove Ads", description: "Play without ads" }]);
  const option = calls[2].body.purchaseOptions[0];
  assert.deepEqual([option.purchaseOptionId, option.buyOption.legacyCompatible, option.newRegionsConfig.availability], ["buy", true, "AVAILABLE"]);
  assert.deepEqual(option.regionalPricingAndAvailabilityConfigs.map(region => [region.regionCode, region.price.units, region.availability]),
    [["US", "2", "AVAILABLE"], ["JP", "450", "AVAILABLE"]]);
  assert.match(calls[3].url, /oneTimeProducts\/remove_ads\/purchaseOptions:batchUpdateStates$/u);
  assert.deepEqual(calls[3].body.requests, [{ activatePurchaseOptionRequest: { packageName: "com.example.game", productId: "remove_ads", purchaseOptionId: "buy" } }]);
  assert.match(result.summary, /one-time product remove_ads \(purchase option buy\): ACTIVE, priced in 2 regions/u);
  const taken = await fetched([{ body: { productId: "remove_ads" } }], () => assert.rejects(ACTIONS.one_time_product.execute({ credentials }, input), /already has one-time product remove_ads/u));
  assert.equal(taken.calls.length, 1);
  const denied = await fetched([{ status: 403, body: { error: { status: "PERMISSION_DENIED", message: "denied" } } }], () => assert.rejects(ACTIONS.one_time_product.execute({ credentials }, input), /403|denied/u));
  assert.equal(denied.calls.length, 1);
  for (const bad of ['@googleplay:one_time_product:com.example.game {"title":"Remove Ads","description":"d","region":"US","price":{"currencyCode":"USD","units":"2"}}',
    '@googleplay:one_time_product:com.example.game/remove_ads {"description":"d","region":"US","price":{"currencyCode":"USD","units":"2"}}',
    '@googleplay:one_time_product:com.example.game/remove_ads {"title":"Remove Ads","description":"d","price":{"currencyCode":"USD","units":"2"}}',
    '@googleplay:one_time_product:com.example.game/Remove_Ads {"title":"Remove Ads","description":"d","region":"US","price":{"currencyCode":"USD","units":"2"}}',
    '@googleplay:one_time_product:com.example.game/remove_ads {"title":"Remove Ads","description":"d","region":"US","price":{"currencyCode":"usd","units":"2"}}',
    '@googleplay:one_time_product:com.example.game/remove_ads {"title":"Remove Ads","description":"d","region":"US","price":{"currencyCode":"USD","units":"2"},"free":true}']) {
    assert.equal(typeof statement(bad), "string", bad);
  }
});

test("a read may name the fields it wants, so a large resource fits a bounded result; a write may not", async () => {
  const input = statement(command("api_read", "monetization.subscriptions.get", { path: { packageName: "sh.xmatrix.app", productId: "pro" },
    query: { fields: "basePlans(basePlanId,state)" } }));
  const { calls } = await fetched([{ body: { basePlans: [{ basePlanId: "monthly", state: "DRAFT" }] } }], () => ACTIONS.api_read.execute({ credentials }, input));
  assert.equal(calls[0].url, `${API}/sh.xmatrix.app/subscriptions/pro?fields=basePlans%28basePlanId%2Cstate%29`);
  for (const bad of [command("api_read", "monetization.subscriptions.get", { path: { packageName: "a.b", productId: "pro" }, query: { fields: "a&alt=media" } }),
    command("api_plan", "monetization.subscriptions.delete", { path: { packageName: "a.b", productId: "pro" }, query: { fields: "x" } })]) {
    assert.equal(typeof statement(bad), "string", bad);
  }
});

test("a body too large for a command rides as the command's attached JSON file; the digest binds its content", async () => {
  const csv = `Question ID,Response\n${"PSL_DATA_COLLECTION,true\n".repeat(4000)}`;
  const file = { messageId: "m1", attachmentId: "a1", name: "body.json", mimeType: "application/json", size: 100_000, hash: "a".repeat(64), version: 1 };
  const files = content => ({ sources: [{ messageId: "m1", attachmentId: "a1" }], inspect: async () => file,
    read: async approved => { assert.deepEqual(approved, file); return new TextEncoder().encode(content); } });
  const good = JSON.stringify({ safetyLabels: csv });
  const request = { path: { packageName: "sh.xmatrix.app" } };
  const planned = await fetched([], () => ACTIONS.api_plan.execute({ credentials, commandFiles: files(good) }, statement(command("api_plan", "applications.dataSafety", request))));
  assert.match(planned.result.summary, /"file": "body.json"/u);
  assert.doesNotMatch(planned.result.summary, /PSL_DATA_COLLECTION/u);
  const input = statement(command("api_write", "applications.dataSafety", { ...request, digest: digestOf(planned.result.summary) }));
  // An approval freezes the file; the approved run has no files of its own and reads the frozen one.
  const prepared = await fetched([], () => ACTIONS.api_write.prepare({ credentials, commandFiles: files(good) }, input));
  assert.deepEqual(JSON.parse(prepared.result.bodyFile), file);
  const written = await fetched([{ body: {} }], () => ACTIONS.api_write.execute({ credentials, commandFiles: { ...files(good), sources: [] } }, prepared.result));
  assert.equal(written.calls[0].url, `${API}/sh.xmatrix.app/dataSafety`);
  assert.equal(written.calls[0].body.safetyLabels, csv);
  await fetched([], () => assert.rejects(ACTIONS.api_write.execute({ credentials, commandFiles: files(JSON.stringify({ safetyLabels: "other" })) }, input), /request or resource changed/u));
  for (const [content, reason] of [["not json", /not a UTF-8 JSON file/u], [JSON.stringify({ safetyLabels: csv, extra: 1 }), /unknown field/u], [JSON.stringify([1]), /one JSON object/u]]) {
    await fetched([], () => assert.rejects(ACTIONS.api_plan.execute({ credentials, commandFiles: files(content) }, statement(command("api_plan", "applications.dataSafety", request))), reason));
  }
  await fetched([], () => assert.rejects(ACTIONS.api_plan.execute({ credentials, commandFiles: files(good) },
    statement(command("api_plan", "applications.dataSafety", { ...request, body: { safetyLabels: "x" } }))), /not both/u));
});

test("base_plans reads each plan's state, period and one region's price, however many regions it is priced in", async () => {
  const regionalConfigs = [...Array.from({ length: 173 }, (_, index) => ({ regionCode: `X${String.fromCharCode(65 + index % 26)}`, price: { currencyCode: "EUR", units: String(index) } })),
    { regionCode: "US", price: { currencyCode: "USD", units: "10" } }];
  const body = { basePlans: [{ basePlanId: "monthly", state: "DRAFT", autoRenewingBasePlanType: { billingPeriodDuration: "P1M" }, regionalConfigs }] };
  const { result } = await fetched([{ body }], () => ACTIONS.base_plans.execute({ credentials }, statement("@googleplay:base_plans:sh.xmatrix.app/pro")));
  assert.match(result.summary, /pro has 1 base plan/u);
  assert.match(result.summary, /"state": "DRAFT"[\s\S]*"period": "P1M"[\s\S]*"regions": 174[\s\S]*"US": \{\s*"currencyCode": "USD",\s*"units": "10"/u);
  assert.deepEqual(statement("@googleplay:base_plans:sh.xmatrix.app/pro JP"), { packageName: "sh.xmatrix.app", productId: "pro", region: "JP" });
  assert.equal(typeof statement("@googleplay:base_plans:sh.xmatrix.app"), "string");
});

test("a used-up Google quota is reported as a quota, never as a missing permission", async () => {
  const input = statement("@googleplay:tracks:sh.xmatrix.app");
  for (const status of [403, 429]) {
    const quota = { status, body: { error: { status: status === 429 ? "RESOURCE_EXHAUSTED" : "PERMISSION_DENIED", message: "Listing releases quota exceeded." } } };
    await fetched([quota, quota, quota, quota], () => assert.rejects(ACTIONS.tracks.execute({ credentials }, input),
      error => /quota for this call is used up; try again later/u.test(error.message) && !/needs this permission/u.test(error.message)));
  }
  const denied = { status: 403, body: { error: { status: "PERMISSION_DENIED", message: "The caller does not have permission" } } };
  await fetched([denied, denied, denied, denied], () => assert.rejects(ACTIONS.tracks.execute({ credentials }, input), /needs this permission/u));
});

test("PUT and allowMissing PATCH treat a 404 snapshot as absent and bind its absence in the digest", async () => {
  const missing = { status: 404, body: { error: { status: "NOT_FOUND", message: "Listing for language 'de-DE' not found." } } };
  const listing = {
    path: { packageName: "sh.xmatrix.app", editId: "edit-1", language: "de-DE" },
    body: { language: "de-DE", title: "xMatrix: Live-Docs & AI Team", shortDescription: "Markdown-Notizen", fullDescription: "Beschreibung" },
  };
  const plan = await fetched([missing], () => ACTIONS.api_plan.execute({ credentials }, statement(command("api_plan", "edits.listings.update", listing))));
  assert.deepEqual(plan.calls.map(call => call.method), ["GET"]);
  assert.match(plan.result.summary, /Target does not exist yet \(edits\.listings\.get returned 404\); the digest binds its absence\./u);
  assert.match(plan.result.summary, /"current": null/u);
  const digest = digestOf(plan.result.summary);
  const writeInput = statement(command("api_write", "edits.listings.update", { ...listing, digest }));
  const created = await fetched([missing, { body: listing.body }], () => ACTIONS.api_write.execute({ credentials }, writeInput));
  assert.deepEqual(created.calls.map(call => `${call.method} ${call.url}`), [
    `GET ${API}/sh.xmatrix.app/edits/edit-1/listings/de-DE`,
    `PUT ${API}/sh.xmatrix.app/edits/edit-1/listings/de-DE`,
  ]);
  assert.deepEqual(created.calls[1].body, listing.body);
  // If the listing appears before api_write runs, the absence digest no longer matches and the write is refused.
  const raced = await fetched([{ body: { language: "de-DE", title: "Existing" } }], () =>
    assert.rejects(ACTIONS.api_write.execute({ credentials }, writeInput), /resource changed/u));
  assert.equal(raced.calls.length, 1);
  // Non-404 errors on PUT snapshot still fail.
  await fetched([{ status: 403, body: { error: { status: "PERMISSION_DENIED", message: "denied" } } }], () =>
    assert.rejects(ACTIONS.api_plan.execute({ credentials }, statement(command("api_plan", "edits.listings.update", listing))), /403|denied/u));
  // PATCH without allowMissing=true and DELETE still reject on 404.
  await fetched([missing], () =>
    assert.rejects(ACTIONS.api_plan.execute({ credentials }, statement(command("api_plan", "edits.listings.patch", listing))), /404/u));
  await fetched([missing], () =>
    assert.rejects(ACTIONS.api_plan.execute({ credentials }, statement(command("api_plan", "edits.listings.delete", { path: listing.path }))), /404/u));
  // PATCH with allowMissing=true treats 404 as absent.
  const sub = {
    path: { packageName: "sh.xmatrix.app", productId: "pro" },
    query: { allowMissing: true, updateMask: "listings", "regionsVersion.version": "2025/03" },
    body: { packageName: "sh.xmatrix.app", productId: "pro", listings: [{ languageCode: "en-US", title: "Pro", description: "Pro plan" }] },
  };
  const upsertInput = statement(command("api_plan", "monetization.subscriptions.patch", sub));
  assert.equal(typeof upsertInput, "object", String(upsertInput));
  const upsert = await fetched([missing], () => ACTIONS.api_plan.execute({ credentials }, upsertInput));
  assert.match(upsert.result.summary, /Target does not exist yet \(monetization\.subscriptions\.get returned 404\)/u);
});
