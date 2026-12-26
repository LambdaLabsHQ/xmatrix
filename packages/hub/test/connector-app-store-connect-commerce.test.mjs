import assert from "node:assert/strict";
import { test } from "node:test";
import {
  linkDatabaseFailures,
} from "@xmatrix/db";
const db = {
  linkDatabaseFailures,
};
import { appStoreConnectEventCard } from "@xmatrix/protocol";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";

import { scheduledTaskFailed } from "../src/scheduled-task-failure.ts";
import { sentryEventMetadata } from "../src/connectors/actions/sentry-event-metadata.ts";
import { appleApp, appStoreConnect } from "../src/connectors/app-store-connect-api.ts";
import { readAppleCommerceStates } from "../src/connectors/app-store-connect-commerce.ts";
import { appReviewSetupCapability } from "../src/connectors/app-store-connect-review-setup.ts";
import { applySetCookies, parseCookies, plainText, webSession } from "../src/connectors/app-store-connect-web.ts";
import * as failure from "../src/connectors/apple-commerce-watch-failure.ts";
import { ProviderRequestError } from "../src/connectors/http.ts";
import { ACTIONS, APP, apps, BUNDLE, credentials, run, statement, version, versions, withApple, writes } from "./support/app-store-connect-double.mjs";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { assertNoSecretLeak, assertRefusedWithoutWrites, assertStatementContract } from "./support/connector-contract.mjs";
import { captureErrorReports, createDiagnosticDatabase, exceptionEvents } from "./support/error-reports.mjs";

const loadCommerce = await compileCommonJsSourceModule(new URL("../src/connectors/app-store-connect-commerce.ts", import.meta.url));
const asc = (spec) => `@appstoreconnect:${spec}`;
const digestOf = (result) => result.value.summary.match(/digest ([a-f0-9]{64})/u)[1];
const refusedNoWrites = (routes, fn, pattern) => assertRefusedWithoutWrites(withApple, routes, fn, pattern, writes);

/* --- Commerce polling & watch drain diagnostics (HUB-C0 / HUB-FZ) --- */

test("commerce polling reads app-scoped product states, rejects unsafe pagination, and recovers transient 401 (HUB-FZ)", async () => {
  const groups = "GET /v1/apps/app/subscriptionGroups";
  const subs = "GET /v1/subscriptionGroups/g1/subscriptions";
  const iaps = "GET /v1/apps/app/inAppPurchasesV2";
  const routes = {
    [groups]: { data: [{ type: "subscriptionGroups", id: "g1" }] },
    [subs]: { data: [{ type: "subscriptions", id: "s1", attributes: { state: "IN_REVIEW" } }] },
    [iaps]: { data: [{ type: "inAppPurchases", id: "i1", attributes: { state: "APPROVED" } }] },
  };
  const read = () => readAppleCommerceStates(appStoreConnect(credentials), "app");
  const actual = await withApple(routes, read);
  assert.deepEqual(actual.value, [{ kind: "subscription", id: "s1", state: "IN_REVIEW" }, { kind: "inAppPurchase", id: "i1", state: "APPROVED" }]);
  assert.ok(actual.calls.every((c) => c.origin === "https://api.appstoreconnect.apple.com" && c.cookie === null));

  for (const bad of [
    { data: [{ type: "subscriptions", id: "s1" }] },
    { data: routes[subs].data, links: { next: "https://foreign.invalid/private" } },
    { data: [], links: { next: "https://api.appstoreconnect.apple.com/v1/subscriptionGroups/other/subscriptions?cursor=2" } },
    { data: [], links: { next: "https://api.appstoreconnect.apple.com/v1/subscriptionGroups/g1/subscriptions?fields[subscriptions]=state&limit=200&cursor=same" } },
  ]) {
    const refused = await withApple({ ...routes, [subs]: bad }, () => read().catch((e) => e));
    assert.ok(refused.value instanceof Error);
    assert.ok(refused.calls.every((c) => c.origin === "https://api.appstoreconnect.apple.com"));
  }

  let clock = 1_766_262_360_000;
  let purchaseHits = 0;
  const recovered = await withApple({
    ...apps,
    [`GET /v1/apps/${APP.id}/subscriptionGroups`]: { data: [{ type: "subscriptionGroups", id: "g1" }] },
    [subs]: { data: [{ type: "subscriptions", id: "s1", attributes: { state: "IN_REVIEW" } }] },
    [`GET /v1/apps/${APP.id}/inAppPurchasesV2`]: () => {
      purchaseHits += 1;
      clock += 1_000;
      return purchaseHits === 1
        ? { status: 401, errors: [{ code: "NOT_AUTHORIZED", detail: "Transient 401." }] }
        : { data: [{ type: "inAppPurchases", id: "i1", attributes: { state: "APPROVED" } }] };
    },
  }, async () => {
    const api = appStoreConnect(credentials, () => clock);
    return readAppleCommerceStates(api, (await appleApp(api, BUNDLE)).id);
  });
  assert.equal(purchaseHits, 2);
  assert.equal(recovered.value.length, 2);
});

function createCommerceDrainer({ request, stage, finish }) {
  const job = { watchId: "watch-1", spaceId: "space-1", credentialVersion: 1, generation: "generation", sourceRef: "appstoreconnect:private.bundle", pending: [] };
  const calls = { finish: [], stage: 0 };
  const repository = {
    claim: async () => [job], current: async () => true, route: async () => null,
    stage: async (...args) => { calls.stage++; return stage(...args); },
    delivered: async () => {}, finish: async (_job, retry) => { calls.finish.push(retry); return finish(); },
  };
  const imports = {
    "@xmatrix/db": db, "@xmatrix/protocol": { appStoreConnectEventCard }, "./apple-commerce-watch-failure": failure, "./http": { ProviderRequestError },
    "./credentials": { appleCommerceRepository: () => repository, connectorCredentialRepository: () => ({
      resolve: async () => ({ version: 1, connectionGeneration: "generation", values: { privateKey: "private-key" } }) }) },
    "./app-store-connect-api": { appStoreConnect: () => ({ request, listComplete: async (p) => ({ rows: (await request(p)).data, included: [] }) }), appleApp: async () => ({ id: "private-app" }) },
    "./event-format": { connectorEvent: (i) => i, record: (v) => v && typeof v === "object" ? v : {}, text: (v) => typeof v === "string" ? v : "" },
    "./event-ingress": { appendToRoutes: async () => {} }, "./app-store-connect-actions": { APP_STORE_CONNECT_COMMERCE_ACTIONS: {} },
    "../product-message-append": { dispatchProductMessageAppend: async () => new Response() }, "../outside-events": { connectorEventArrived: async () => {} },
  };
  const { drainAppleCommerce } = loadCommerce((name) => {
    if (!imports[name]) throw new Error(`unexpected commerce import ${name}`);
    return imports[name];
  });
  return { calls, run: () => drainAppleCommerce({}) };
}

async function captureDrainReport(t, runDrain) {
  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});
  await assert.rejects(runDrain, (error) => {
    assert.equal(error.message, "1 Apple commerce watches will retry; no snapshot or pending event was discarded");
    scheduledTaskFailed("Apple commerce recovery", error);
    return true;
  });
  await sendErrorReports();
  const [event] = exceptionEvents(envelopes);
  const metadata = sentryEventMetadata({ tags: [{ key: "operation", value: event.tags.operation }], context: event.extra }).join("\n");
  assertNoSecretLeak(`${JSON.stringify(event.extra)}\n${JSON.stringify(event.exception ?? "")}\n${metadata}`, [/private-/u]);
  return { event, metadata };
}

test("commerce drain failure diagnostics preserve phase/status/database evidence without leaking provider text (HUB-C0/FZ)", async (t) => {
  const p502 = createCommerceDrainer({ request: async () => { throw new ProviderRequestError(502, "App Store Connect returned 502: private-apple-detail"); }, stage: () => [], finish: async () => {} });
  const r502 = await captureDrainReport(t, p502.run);
  assert.deepEqual([p502.calls.finish, p502.calls.stage], [[true], 0]);
  assert.deepEqual(JSON.parse(r502.event.extra.apple_commerce_watch_failure), [{ phase: "snapshot", status: 502, kind: "provider", code: "unclassified", retryRecorded: true }]);
  assert.match(r502.metadata, /Apple commerce watch failure: snapshot · provider · HTTP 502 · unclassified · retry recorded/u);

  const p401 = createCommerceDrainer({ request: async () => { throw new ProviderRequestError(401, "401: private-apple-detail", "http_status"); }, stage: () => [], finish: async () => {} });
  const r401 = await captureDrainReport(t, p401.run);
  assert.deepEqual(JSON.parse(r401.event.extra.apple_commerce_watch_failure), [{ phase: "snapshot", status: 401, kind: "provider", code: "http_status", retryRecorded: true }]);

  const database = createDiagnosticDatabase({ connectionString: "postgres://private-host", shardId: "shard-0",
    poolFactory: () => ({ async connect() { return { async query() { throw new Error("Query read timeout"); }, release() {} }; }, async end() {} }) });
  let stageError;
  try { await database.transaction({ requestId: "private-request", operation: "app.apple-commerce.stage" }, async () => {}); } catch (e) { stageError = e; }
  const dbDrain = createCommerceDrainer({ request: async () => ({ data: [] }), stage: () => { throw stageError; }, finish: async () => { throw new Error("private-finish-lease"); } });
  const rDb = await captureDrainReport(t, dbDrain.run);
  assert.deepEqual(JSON.parse(rDb.event.extra.apple_commerce_watch_failure), [
    { phase: "stage", status: 0, kind: "database", code: "QUERY_READ_TIMEOUT", retryRecorded: false },
    { phase: "finish", status: 0, kind: "unclassified", code: "unclassified", retryRecorded: false },
  ]);
  assert.match(rDb.metadata, /Database failure 1: app\.apple-commerce\.stage · shard-0 · transaction · begin · database_phase_begin_v1 · QUERY_READ_TIMEOUT/u);

  const valid = { phase: "deliver", status: 503, kind: "provider", code: "unclassified", retryRecorded: true };
  assert.deepEqual(sentryEventMetadata({ context: { apple_commerce_watch_failure: JSON.stringify([valid]) } }),
    ["Apple commerce watch failure: deliver · provider · HTTP 503 · unclassified · retry recorded"]);
  for (const invalid of [[{ ...valid, detail: "private-apple-detail" }], [{ ...valid, phase: "private-phase" }],
    [{ ...valid, code: "private-code" }], [{ ...valid, status: 999 }], [{ ...valid, retryRecorded: "true" }], Array(9).fill(valid), "private-apple-detail"]) {
    assert.deepEqual(sentryEventMetadata({ context: { apple_commerce_watch_failure: JSON.stringify(invalid), body: "private-body" } }), []);
  }
});

/* --- In-App Purchases & Subscriptions (including #1384 cursor/prepare/replay) --- */

test("in-app purchases: validation, listing, cursor continuation, submission, prepare freeze, and replay (#1384)", async () => {
  assertStatementContract(statement, {
    valid: [
      [asc(`in_app_purchases:${BUNDLE}`), { app: BUNDLE }],
      [asc(`submit_in_app_purchases:${BUNDLE} app.beans.starter`), { app: BUNDLE, products: "app.beans.starter" }],
    ],
    invalid: [asc(`in_app_purchases:${BUNDLE} extra`), asc(`submit_in_app_purchases:${BUNDLE} has/slash`)],
  });

  const purchase = (id, productId, type, state) => ({ type: "inAppPurchases", id, attributes: { productId, name: productId.split(".").at(-1), inAppPurchaseType: type, state } });
  const catalog = (...rows) => ({
    ...apps, "GET /v1/apps/6760000001/inAppPurchasesV2": { data: rows }, "GET /v1/reviewSubmissions": { data: [] },
    "POST /v1/reviewSubmissions": { data: { type: "reviewSubmissions", id: "draft-1", attributes: { state: "READY_FOR_REVIEW" } } },
    "GET /v1/reviewSubmissions/draft-1/items": { data: [] },
    "GET /v2/inAppPurchases/p-1/versions": { data: [{ type: "inAppPurchaseVersions", id: "iv-1", attributes: { state: "PREPARE_FOR_SUBMISSION" } }] },
    "GET /v2/inAppPurchases/p-2/versions": { data: [{ type: "inAppPurchaseVersions", id: "iv-old", attributes: { state: "APPROVED" } }] },
    "POST /v1/inAppPurchaseVersions": (c) => ({ data: { type: "inAppPurchaseVersions", id: `iv-${c.body.relationships.inAppPurchase.data.id}` } }),
    "POST /v1/reviewSubmissionItems": (c) => ({ data: { type: "reviewSubmissionItems", id: `item-${c.body.relationships.inAppPurchaseVersion.data.id}` } }),
  });
  const itemsOf = (calls) => calls.filter((c) => c.method === "POST" && c.path === "/v1/reviewSubmissionItems").map((c) => c.body.relationships.inAppPurchaseVersion.data.id);

  const rows = [purchase("p-1", "app.beans.starter", "CONSUMABLE", "READY_TO_SUBMIT"), purchase("p-2", "app.beans.propack", "CONSUMABLE", "READY_TO_SUBMIT"),
    purchase("p-4", "app.passport.lifetime", "NON_CONSUMABLE", "MISSING_METADATA"), purchase("p-3", "app.beans.old", "CONSUMABLE", "APPROVED")];
  assert.match((await run(catalog(...rows), asc(`in_app_purchases:${BUNDLE}`))).value.summary, /app\.beans\.propack\tpropack\tCONSUMABLE\tREADY_TO_SUBMIT/u);
  const sent = await run(catalog(...rows), asc(`submit_in_app_purchases:${BUNDLE}`));
  assert.deepEqual(itemsOf(sent.calls), ["iv-1", "iv-p-2"]);
  assert.ok(!sent.calls.some((c) => c.path === "/v1/inAppPurchaseSubmissions" || c.method === "PATCH"));
  await refusedNoWrites(catalog(...rows), () => ACTIONS.submit_in_app_purchases.execute({ credentials }, { app: BUNDLE, products: "app.beans.starter app.passport.lifetime" }), /MISSING_METADATA/u);
  await refusedNoWrites(catalog(...rows), () => ACTIONS.submit_in_app_purchases.execute({ credentials }, { app: BUNDLE, products: "app.beans.mega" }), /no In-App Purchase app\.beans\.mega/u);

  const sixPages = { ...catalog(), "GET /v1/apps/6760000001/inAppPurchasesV2": (c) => {
    const page = Number(c.query.cursor ?? "1");
    return { data: [purchase(`p-${page}`, `app.beans.page${page}`, "CONSUMABLE", "READY_TO_SUBMIT")],
      ...(page < 6 ? { links: { next: `https://api.appstoreconnect.apple.com/v1/apps/6760000001/inAppPurchasesV2?cursor=${page + 1}` } } : {}) };
  } };
  const first = await run(sixPages, asc(`in_app_purchases:${BUNDLE}`));
  const cursor = first.value.summary.match(/Continue with cursor:([A-Za-z0-9_-]+)/u)[1];
  const second = await run(sixPages, asc(`in_app_purchases:${BUNDLE} cursor:${cursor}`));
  assert.match(second.value.summary, /app\.beans\.page6/u);
  assert.doesNotMatch(second.value.summary, /list is incomplete/u);

  const pagedInfinite = { ...catalog(), "GET /v1/apps/6760000001/inAppPurchasesV2": (c) => {
    const next = Number(c.query.cursor ?? "1") + 1;
    return { data: next === 2 ? [purchase("p-1", "app.beans.starter", "CONSUMABLE", "READY_TO_SUBMIT")] : [],
      links: { next: `https://api.appstoreconnect.apple.com/v1/apps/6760000001/inAppPurchasesV2?cursor=${next}` } };
  } };
  await refusedNoWrites(pagedInfinite, () => ACTIONS.submit_in_app_purchases.execute({ credentials }, { app: BUNDLE, products: "" }), /no purchases were submitted/u);
  await assert.rejects(run({ ...catalog(), "GET /v1/apps/6760000001/inAppPurchasesV2": { data: [], links: { next: "https://evil.example/v1/apps" } } }, asc(`in_app_purchases:${BUNDLE}`)), /outside its API/u);

  // Prepare freezes exact identities, survives partial failure on replay, rejects tampered digest.
  let activeRows = [purchase("p-1", "app.beans.starter", "CONSUMABLE", "READY_TO_SUBMIT"), purchase("p-2", "app.beans.propack", "CONSUMABLE", "READY_TO_SUBMIT")];
  const draftItems = [];
  let failSecond = true;
  const prepRoutes = {
    ...apps, "GET /v1/apps/6760000001/inAppPurchasesV2": () => ({ data: activeRows }),
    "GET /v1/reviewSubmissions": () => ({ data: draftItems.length ? [{ type: "reviewSubmissions", id: "draft-1", attributes: { state: "READY_FOR_REVIEW" } }] : [] }),
    "POST /v1/reviewSubmissions": { data: { type: "reviewSubmissions", id: "draft-1", attributes: { state: "READY_FOR_REVIEW" } } },
    "GET /v1/reviewSubmissions/draft-1/items": () => ({ data: draftItems.map((vid, i) => ({ type: "reviewSubmissionItems", id: `item-${i}`, relationships: { inAppPurchaseVersion: { data: { type: "inAppPurchaseVersions", id: vid } } } })) }),
    "GET /v2/inAppPurchases/p-1/versions": { data: [{ type: "inAppPurchaseVersions", id: "iv-1", attributes: { state: "PREPARE_FOR_SUBMISSION" } }] },
    "GET /v2/inAppPurchases/p-2/versions": { data: [{ type: "inAppPurchaseVersions", id: "iv-2", attributes: { state: "PREPARE_FOR_SUBMISSION" } }] },
    "POST /v1/reviewSubmissionItems": (c) => {
      const vid = c.body.relationships.inAppPurchaseVersion.data.id;
      if (vid === "iv-2" && failSecond) { failSecond = false; return { status: 500, errors: [{ detail: "transient Apple failure" }] }; }
      draftItems.push(vid);
      return { data: { type: "reviewSubmissionItems", id: `item-${vid}` } };
    },
  };
  const prep = await withApple(prepRoutes, () => ACTIONS.submit_in_app_purchases.prepare({ credentials }, { app: BUNDLE, products: "" }));
  assert.deepEqual(writes(prep.calls), []);
  activeRows = [...activeRows, purchase("p-3", "app.beans.surprise", "CONSUMABLE", "READY_TO_SUBMIT")];
  await withApple(prepRoutes, () => assert.rejects(ACTIONS.submit_in_app_purchases.execute({ credentials }, prep.value), /transient Apple failure/u));
  const replayed = await withApple(prepRoutes, () => ACTIONS.submit_in_app_purchases.execute({ credentials }, prep.value));
  assert.deepEqual([draftItems, itemsOf(replayed.calls)], [["iv-1", "iv-2"], ["iv-2"]]);
  assert.doesNotMatch(replayed.value.summary, /app\.beans\.surprise/u);
  await refusedNoWrites(prepRoutes, () => ACTIONS.submit_in_app_purchases.execute({ credentials }, { ...prep.value, preparedDigest: "0".repeat(64) }), /no longer matches/u);
});

test("subscriptions: validation, listing, cursor continuation, inflight reuse, truncation refusal, and prepare freeze (#1384)", async () => {
  assertStatementContract(statement, {
    valid: [
      [asc(`subscriptions:${BUNDLE}`), { app: BUNDLE }],
      [asc(`submit_subscriptions:${BUNDLE}`), { app: BUNDLE, products: "" }],
      [asc(`submit_subscriptions:${BUNDLE} app.pro.monthly app.pro.annual`), { app: BUNDLE, products: "app.pro.monthly app.pro.annual" }],
    ],
    invalid: [asc(`subscriptions:${BUNDLE} extra`), asc(`submit_subscriptions:${BUNDLE} has/slash`), asc("submit_subscriptions:has/slash")],
  });

  const sub = (id, productId, state) => ({ type: "subscriptions", id, attributes: { productId, name: productId.split(".").at(-1), state, groupLevel: 1, subscriptionPeriod: id === "s-year" ? "ONE_YEAR" : "ONE_MONTH" } });
  const catalog = (...rows) => ({ ...apps, "GET /v1/apps/6760000001/subscriptionGroups": { data: [{ type: "subscriptionGroups", id: "g-1", attributes: { referenceName: "Pro" } }] }, "GET /v1/subscriptionGroups/g-1/subscriptions": { data: rows } });
  const submitted = {
    "GET /v1/reviewSubmissions": { data: [] }, "POST /v1/reviewSubmissions": { data: { type: "reviewSubmissions", id: "draft-1", attributes: { state: "READY_FOR_REVIEW" } } },
    "GET /v1/reviewSubmissions/draft-1/items": { data: [] }, "GET /v1/subscriptionGroups/g-1/versions": { data: [] },
    "GET /v1/subscriptions/s-month/versions": { data: [{ type: "subscriptionVersions", id: "sv-old", attributes: { state: "APPROVED" } }] },
    "GET /v1/subscriptions/s-year/versions": { data: [{ type: "subscriptionVersions", id: "sv-year", attributes: { state: "PREPARE_FOR_SUBMISSION" } }] },
    "POST /v1/subscriptionGroupVersions": { data: { type: "subscriptionGroupVersions", id: "gv-1" } },
    "POST /v1/subscriptionVersions": (c) => ({ data: { type: "subscriptionVersions", id: `sv-${c.body.relationships.subscription.data.id}` } }),
    "POST /v1/reviewSubmissionItems": (c) => ({ data: { type: "reviewSubmissionItems", id: `item-${Object.keys(c.body.relationships).join("-")}` } }),
  };
  const itemsOf = (calls) => calls.filter((c) => c.method === "POST" && c.path === "/v1/reviewSubmissionItems")
    .map((c) => Object.entries(c.body.relationships).find(([k]) => k !== "reviewSubmission")).map(([k, v]) => `${k}:${v.data.id}`);

  assert.match((await run(catalog(sub("s-month", "app.pro.monthly", "READY_TO_SUBMIT"), sub("s-year", "app.pro.annual", "APPROVED")), asc(`subscriptions:${BUNDLE}`))).value.summary, /Pro\tapp\.pro\.monthly.*READY_TO_SUBMIT/u);
  const sent = await run({ ...catalog(sub("s-month", "app.pro.monthly", "READY_TO_SUBMIT"), sub("s-year", "app.pro.annual", "READY_TO_SUBMIT"), sub("s-old", "app.pro.legacy", "APPROVED")), ...submitted }, asc(`submit_subscriptions:${BUNDLE}`));
  assert.deepEqual(itemsOf(sent.calls), ["subscriptionGroupVersion:gv-1", "subscriptionVersion:sv-s-month", "subscriptionVersion:sv-year"]);
  const again = await run({ ...catalog(sub("s-year", "app.pro.annual", "READY_TO_SUBMIT")), ...submitted,
    "GET /v1/reviewSubmissions": { data: [{ type: "reviewSubmissions", id: "draft-1", attributes: { state: "READY_FOR_REVIEW" } }] },
    "GET /v1/subscriptionGroups/g-1/versions": { data: [{ type: "subscriptionGroupVersions", id: "gv-ok", attributes: { state: "APPROVED" } }] },
    "GET /v1/reviewSubmissions/draft-1/items": { data: [{ type: "reviewSubmissionItems", id: "i-1", relationships: { subscriptionVersion: { data: { type: "subscriptionVersions", id: "sv-year" } } } }] } }, asc(`submit_subscriptions:${BUNDLE}`));
  assert.deepEqual(writes(again.calls), []);
  assert.deepEqual(writes((await run(catalog(sub("s-old", "app.pro.legacy", "APPROVED")), asc(`submit_subscriptions:${BUNDLE}`))).calls), []);

  const inflight = await run({ ...catalog(sub("s-month", "app.pro.monthly", "READY_TO_SUBMIT")), ...submitted,
    "GET /v1/subscriptions/s-month/versions": { data: [{ type: "subscriptionVersions", id: "sv-wait", attributes: { state: "WAITING_FOR_REVIEW" } }] },
    "POST /v1/subscriptionGroupVersions": { status: 409, errors: [{ status: "409", code: "ENTITY_ERROR", detail: "There is already an inflight version with id '040f6de5-a2af-4f2d-bafa-8038b1448b51' for subscriptionGroup 22456053." }] } }, asc(`submit_subscriptions:${BUNDLE}`));
  assert.deepEqual(itemsOf(inflight.calls), ["subscriptionGroupVersion:040f6de5-a2af-4f2d-bafa-8038b1448b51", "subscriptionVersion:sv-wait"]);

  await refusedNoWrites({ ...catalog(sub("s-month", "app.pro.monthly", "READY_TO_SUBMIT")), ...submitted, "GET /v1/reviewSubmissions": { data: [{ type: "reviewSubmissions", id: "r-9", attributes: { state: "WAITING_FOR_REVIEW" } }] } },
    () => ACTIONS.submit_subscriptions.execute({ credentials }, { app: BUNDLE, products: "" }), /WAITING_FOR_REVIEW/u);
  await refusedNoWrites({ ...catalog(sub("s-month", "app.pro.monthly", "READY_TO_SUBMIT"), sub("s-year", "app.pro.annual", "WAITING_FOR_REVIEW")), ...submitted },
    () => ACTIONS.submit_subscriptions.execute({ credentials }, { app: BUNDLE, products: "app.pro.monthly app.pro.annual" }), /app\.pro\.annual is WAITING_FOR_REVIEW/u);
  await refusedNoWrites({ ...catalog(sub("s-month", "app.pro.monthly", "READY_TO_SUBMIT")), ...submitted },
    () => ACTIONS.submit_subscriptions.execute({ credentials }, { app: BUNDLE, products: "app.pro.weekly" }), /no subscription app\.pro\.weekly/u);

  const sixPages = { ...apps, "GET /v1/apps/6760000001/subscriptionGroups": { data: [{ type: "subscriptionGroups", id: "g-1", attributes: { referenceName: "Pro" } }] },
    "GET /v1/subscriptionGroups/g-1/subscriptions": (c) => {
      const page = Number(c.query.cursor ?? "1");
      return { data: [sub(`s-${page}`, `app.pro.tier${page}`, "READY_TO_SUBMIT")],
        ...(page < 6 ? { links: { next: `https://api.appstoreconnect.apple.com/v1/subscriptionGroups/g-1/subscriptions?cursor=${page + 1}` } } : {}) };
    } };
  const first = await run(sixPages, asc(`subscriptions:${BUNDLE}`));
  const cursor = first.value.summary.match(/Continue with cursor:([A-Za-z0-9_-]+)/u)[1];
  assert.match((await run(sixPages, asc(`subscriptions:${BUNDLE} cursor:${cursor}`))).value.summary, /app\.pro\.tier6/u);

  let subState = "READY_TO_SUBMIT";
  const prepRoutes = { ...apps, "GET /v1/apps/6760000001/subscriptionGroups": { data: [{ type: "subscriptionGroups", id: "g-1", attributes: { referenceName: "Pro" } }] },
    "GET /v1/subscriptionGroups/g-1/subscriptions": () => ({ data: [sub("s-month", "app.pro.monthly", subState)] }), ...submitted };
  const prep = await withApple(prepRoutes, () => ACTIONS.submit_subscriptions.prepare({ credentials }, { app: BUNDLE, products: "" }));
  subState = "MISSING_METADATA";
  await refusedNoWrites(prepRoutes, () => ACTIONS.submit_subscriptions.execute({ credentials }, prep.value), /now MISSING_METADATA/u);
});

/* --- Official OpenAPI operations (api_operations / api_schema / api_read / api_plan / api_write) --- */

test("official API operations: schema validation, authority, snapshot digests, relationship completeness, and assetToken tolerance", async () => {
  const cmd = (action, op, req = {}) => asc(`${action}:${op} ${JSON.stringify(req)}`);
  const update = { path: { id: "app-1" }, body: { data: { type: "apps", id: "app-1", attributes: { subscriptionStatusUrl: "https://example.com/apple/notifications", subscriptionStatusUrlVersion: "V2" } } } };
  const appRow = (name) => ({ type: "apps", id: "app-1", attributes: { name } });

  assertStatementContract(statement, {
    invalid: [
      cmd("api_read", "apps_getInstance", { path: { id: "../users" } }),
      cmd("api_read", "apps_getInstance", { path: { id: "https://evil.test/app" } }),
      cmd("api_read", "apps_getInstance", { path: { id: "app-1" }, query: { arbitrary: true } }),
      cmd("api_read", "apps_getCollection", { query: { limit: 201 } }),
      cmd("api_read", "apps_getCollection", { query: { "fields[apps]": ["demoAccountPassword"] } }),
      cmd("api_read", "subscriptions_createInstance", { body: { data: { type: "subscriptions", attributes: {} } } }),
      cmd("api_read", "apps_updateInstance", { ...update, body: { data: { type: "apps", id: "app-1", attributes: { subscriptionStatusUrlVersion: "made-up" } } } }),
      cmd("api_read", "__proto__"),
      asc('api_read:apps_getCollection {"query":{"__proto__":{}}}'),
      [cmd("api_plan", "appStoreReviewDetails_updateInstance", { path: { id: "review-1" }, body: { data: { type: "appStoreReviewDetails", id: "review-1", attributes: { demoAccountPassword: "never" } } } }), /credentials/u],
    ],
  });
  assert.equal((await withApple({}, async () => {
    await assert.rejects(ACTIONS.api_read.execute({ credentials: {} }, statement(cmd("api_read", "apps_updateInstance", update))), /cannot run through api_read/u);
    await assert.rejects(ACTIONS.api_write.execute({ credentials: {} }, statement(cmd("api_write", "apps_getCollection"))), /Use api_read/u);
  })).calls.length, 0);

  assert.match((await ACTIONS.api_operations.execute({ credentials: {} }, { search: "subscriptionPlanAvailabilities" })).summary, /subscriptionPlanAvailabilities_createInstance/u);
  assert.match((await ACTIONS.api_schema.execute({ credentials: {} }, { name: "SubscriptionCreateRequest" })).summary, /productId[\s\S]*subscriptionPeriod/u);
  await assert.rejects(ACTIONS.api_schema.execute({ credentials: {} }, { name: "constructor" }), /unresolved schema/u);

  const read = await run({ "GET /v1/apps": { data: appRow("Example"), included: [{ type: "appStoreReviewDetails", id: "r1",
    attributes: { contactEmail: "private-contact@example.com", notes: "private-notes", demoAccountName: "private-login", demoAccountPassword: "private-password", demoAccountRequired: true } }],
    links: { next: "https://api.appstoreconnect.apple.com/v1/apps?cursor=next" } } }, cmd("api_read", "apps_getCollection", { query: { "fields[apps]": ["name", "bundleId"], limit: 10, cursor: "next" } }));
  assert.deepEqual(read.calls[0].query, { "fields[apps]": "name,bundleId", limit: "10", cursor: "next" });
  assertNoSecretLeak(read.value.summary, [/private-(?:contact|notes|login|password)/u]);

  // Write plan/digest binding, permission recheck, stale snapshot refusal, and malformed response uncertainty.
  let current = appRow("Before");
  const routes = { "GET /v1/apps/app-1": () => ({ data: current }), "PATCH /v1/apps/app-1": (c) => { current = { ...current, attributes: { ...current.attributes, ...c.body.attributes } }; return { data: current }; } };
  const preview = await run(routes, cmd("api_plan", "apps_updateInstance", update));
  const writeInput = statement(cmd("api_write", "apps_updateInstance", { ...update, digest: digestOf(preview) }));
  let grants = 0;
  const accepted = await withApple(routes, () => ACTIONS.api_write.execute({ credentials, authorizeWrite: async () => { grants++; } }, writeInput));
  assert.deepEqual([grants, writes(accepted.calls)], [1, ["PATCH /v1/apps/app-1"]]);
  await refusedNoWrites(routes, () => ACTIONS.api_write.execute({ credentials }, writeInput), /resource changed/u);
  const nextPlan = await run(routes, cmd("api_plan", "apps_updateInstance", update));
  await refusedNoWrites(routes, () => ACTIONS.api_write.execute({ credentials, authorizeWrite: async () => { throw new Error("grant revoked"); } },
    statement(cmd("api_write", "apps_updateInstance", { ...update, digest: digestOf(nextPlan) }))), /grant revoked/u);
  await withApple({ "GET /v1/apps/app-1": { data: appRow("Before") }, "PATCH /v1/apps/app-1": {} },
    () => assert.rejects(ACTIONS.api_write.execute({ credentials }, statement(cmd("api_write", "apps_updateInstance", { ...update, digest: digestOf(preview) }))), /could not be verified/u));

  // Deletes, collection-scoped snapshots, nullable subscription creates, CSV reads, and assetToken invariance.
  const delReq = { path: { id: "reply-1" } };
  const delRoutes = { "GET /v1/customerReviewResponses/reply-1": { data: { type: "customerReviewResponses", id: "reply-1", attributes: { responseBody: "old" } } }, "DELETE /v1/customerReviewResponses/reply-1": null };
  const delPlan = await run(delRoutes, cmd("api_plan", "customerReviewResponses_deleteInstance", delReq));
  assert.deepEqual(writes((await run(delRoutes, cmd("api_write", "customerReviewResponses_deleteInstance", { ...delReq, digest: digestOf(delPlan) }))).calls), ["DELETE /v1/customerReviewResponses/reply-1"]);

  const subReq = { body: { data: { type: "subscriptions", attributes: { name: "Monthly", productId: "com.example.monthly", subscriptionPeriod: "ONE_MONTH", familySharable: null }, relationships: { group: { data: { type: "subscriptionGroups", id: "group-1" } } } } } };
  const subPlan = await run({}, cmd("api_plan", "subscriptions_createInstance", subReq));
  assert.deepEqual(writes((await run({ "POST /v1/subscriptions": (c) => ({ data: { type: "subscriptions", id: "sub-1", attributes: c.body.attributes } }) }, cmd("api_write", "subscriptions_createInstance", { ...subReq, digest: digestOf(subPlan) }))).calls), ["POST /v1/subscriptions"]);
  assert.match((await run({ "GET /v1/subscriptionOfferCodeOneTimeUseCodes/codes-1/values": new Response("CODE-1\nCODE-2", { headers: { "content-type": "text/csv" } }) }, cmd("api_read", "subscriptionOfferCodeOneTimeUseCodes_values_getToOneRelated", { path: { id: "codes-1" } }))).value.summary, /CODE-1/u);

  const source = { operation: "subscriptions_introductoryOffers_getToManyRelated", path: { id: "sub-1" } };
  let offer = { type: "subscriptionIntroductoryOffers", id: "offer-1", attributes: { endDate: "2026-12-31" } };
  const offerRoutes = { "GET /v1/subscriptions/sub-1/introductoryOffers": () => ({ data: [offer] }), "DELETE /v1/subscriptionIntroductoryOffers/offer-1": null };
  const offerPlan = await run(offerRoutes, cmd("api_plan", "subscriptionIntroductoryOffers_deleteInstance", { path: { id: "offer-1" }, snapshot: source }));
  offer = { ...offer, id: "other" };
  await refusedNoWrites(offerRoutes, () => ACTIONS.api_write.execute({ credentials }, statement(cmd("api_write", "subscriptionIntroductoryOffers_deleteInstance", { path: { id: "offer-1" }, snapshot: source, digest: digestOf(offerPlan) }))), /exactly one complete target/u);
  await withApple(offerRoutes, () => assert.rejects(ACTIONS.api_plan.execute({ credentials }, statement(cmd("api_plan", "subscriptionIntroductoryOffers_deleteInstance", { path: { id: "offer-1" }, snapshot: { ...source, query: { "fields[subscriptionIntroductoryOffers]": ["endDate"] } } }))), /no sparse fields/u));

  // Relationship completeness + empty/null relationships + assetToken stability.
  const relPath = "/v1/appScreenshotSets/set-1/relationships/appScreenshots";
  const relReq = { path: { id: "set-1" }, body: { data: [{ type: "appScreenshots", id: "shot-1" }] } };
  for (const badRel of [{ data: relReq.body.data, links: { next: "https://api.appstoreconnect.apple.com/next" } }, { data: relReq.body.data, meta: { paging: { total: 2 } } }, { data: [...relReq.body.data, ...relReq.body.data] }, { data: [{}] }]) {
    await refusedNoWrites({ [`GET ${relPath}`]: badRel }, () => ACTIONS.api_plan.execute({ credentials }, statement(cmd("api_plan", "appScreenshotSets_appScreenshots_replaceToManyRelationship", relReq))), /complete.*relationship/u);
  }
  const emptyRelRoutes = { [`GET ${relPath}`]: { data: [], links: { next: null }, meta: { paging: { total: 0 } } }, [`PATCH ${relPath}`]: {} };
  const emptyPlan = await run(emptyRelRoutes, cmd("api_plan", "appScreenshotSets_appScreenshots_replaceToManyRelationship", { path: { id: "set-1" }, body: { data: [] } }));
  assert.deepEqual(writes((await run(emptyRelRoutes, cmd("api_write", "appScreenshotSets_appScreenshots_replaceToManyRelationship", { path: { id: "set-1" }, body: { data: [] }, digest: digestOf(emptyPlan) }))).calls), [`PATCH ${relPath}`]);

  let reads = 0, checksum = "a";
  const shotRoutes = { "GET /v1/subscriptionAppStoreReviewScreenshots/shot-1": () => ({ data: { type: "subscriptionAppStoreReviewScreenshots", id: "shot-1",
    attributes: { fileName: "SOURCE", fileSize: 10, sourceFileChecksum: checksum, assetToken: `token-${++reads}`, assetDeliveryState: { state: "COMPLETE" } } } }), "DELETE /v1/subscriptionAppStoreReviewScreenshots/shot-1": null };
  const shotPlan = await run(shotRoutes, cmd("api_plan", "subscriptionAppStoreReviewScreenshots_deleteInstance", { path: { id: "shot-1" } }));
  assert.deepEqual(writes((await run(shotRoutes, cmd("api_write", "subscriptionAppStoreReviewScreenshots_deleteInstance", { path: { id: "shot-1" }, digest: digestOf(shotPlan) }))).calls), ["DELETE /v1/subscriptionAppStoreReviewScreenshots/shot-1"]);
  checksum = "b";
  await refusedNoWrites(shotRoutes, () => ACTIONS.api_write.execute({ credentials }, statement(cmd("api_write", "subscriptionAppStoreReviewScreenshots_deleteInstance", { path: { id: "shot-1" }, digest: digestOf(shotPlan) }))), /resource changed/u);
});

/* --- Website session, Review Center, Review Setup, Web Records, and Web Management --- */

test("web session, review messages/drafts/attachments, private review setup, create_app, privacy, sandbox, and rating reset", async () => {
  // Cookies & plainText
  assert.deepEqual([...parseCookies("Cookie: myacinfo=abc; dqsid=x=y; bad name=1; empty=; ;  itctx=2 ")],
    [["myacinfo", "abc"], ["dqsid", "x=y"], ["empty", ""], ["itctx", "2"]]);
  const cookies = parseCookies("a=1; b=2; c=3");
  assert.equal(applySetCookies(cookies, ["a=1; Path=/", "b=9; Secure", "c=; Max-Age=0", "d=4; Expires=Wed, 01 Jan 2020 00:00:00 GMT"]), true);
  assert.deepEqual([...cookies], [["a", "1"], ["b", "9"]]);
  assert.equal(plainText("<div>One &lt;two&gt;</div><p>three&nbsp;&amp; four</p>"), "One <two>\nthree & four");

  // Web session & review_messages cookie rotation + expiry + streaming size limit + write revalidation.
  const keys = { ...credentials, webSession: "Cookie: myacinfo=abc123; dqsid=old; itctx=t1" };
  const runWeb = (action, input, routes, creds = keys) => {
    const saved = [];
    return withApple(routes, () => ACTIONS[action].execute({ credentials: creds, saveCredentials: async (f) => { saved.push(f); } }, input)).then((o) => ({ ...o, saved }));
  };
  const root = "/iris/v1";
  const threadsPath = `${root}/apps/6760000001/resolutionCenterThreads`;
  const msgPath = `${root}/resolutionCenterThreads/thread-1/resolutionCenterMessages`;
  const draftPath = `${root}/resolutionCenterThreads/thread-1/resolutionCenterDraftMessage`;
  const thread = { type: "resolutionCenterThreads", id: "thread-1", attributes: { threadType: "REJECTION_REVIEW_SUBMISSION", lastMessageResponseDate: "2026-10-13T04:55:00Z" } };

  const reviewRead = await runWeb("review_messages", { app: BUNDLE }, {
    ...apps,
    [`GET ${threadsPath}`]: { data: [thread], responseHeaders: { "set-cookie": "dqsid=new; Path=/; Secure; HttpOnly" } },
    [`GET ${msgPath}`]: { data: [{ type: "resolutionCenterMessages", id: "m1", attributes: { createdDate: "2026-10-13T04:55:00Z", messageBody: "<p>Guideline 2.1</p><br>```" }, relationships: { fromActor: { data: { type: "actors", id: "apple" } } } }],
      included: [{ type: "actors", id: "apple", attributes: { actorType: "APPLE" } }] },
    [`GET ${root}/reviewRejections`]: { data: [{ type: "reviewRejections", id: "r1", attributes: { reasons: [{ reasonSection: "2.1", reasonDescription: "Information Needed", reasonCode: "2.1.0" }] } }] },
  });
  assert.deepEqual(reviewRead.saved, [{ webSession: "myacinfo=abc123; dqsid=new; itctx=t1" }]);
  assert.match(reviewRead.value.summary, /2\.1 Information Needed \(2\.1\.0\)[\s\S]*Guideline 2\.1/u);
  await assert.rejects(runWeb("review_messages", { app: BUNDLE }, { ...apps, [`GET ${threadsPath}`]: { status: 401, errors: [] } }), /web session is missing or has expired/u);
  const ws = await runWeb("web_session", {}, {
    "GET /olympus/v1/session": { user: { fullName: "Daniel Hu", emailAddress: "x@example.com" }, provider: { providerId: 1234567, name: "MadeByRobot, LLC" } },
    "GET /WebObjects/iTunesConnect.woa/ra/paymentConsolidation/providers/1234567/sapVendorNumbers": { data: [{ sapVendorNumber: "94249739" }] },
  });
  assertNoSecretLeak(ws.value.summary, ["x@example.com"]);
  assert.deepEqual(ws.saved, [{ vendorNumber: "94249739" }]);

  let cancelled = false;
  await withApple({ [`GET ${root}/reviewRejections`]: new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(2 * 1024 * 1024 + 1)); }, cancel() { cancelled = true; } })) },
    () => assert.rejects(webSession({ credentials: keys }).read(`${root}/reviewRejections`), /size limit/u));
  assert.equal(cancelled, true);
  await refusedNoWrites({ [`POST ${root}/resolutionCenterMessages`]: {} },
    () => webSession({ credentials: keys, authorizeWrite: async () => { throw new Error("permission was revoked"); } }).send("POST", `${root}/resolutionCenterMessages`, {}), /permission was revoked/u);

  // Review drafts & attachments: create, update, delete, send, attachment URL validation.
  const att = (id, url = "https://apple-assets.s3.amazonaws.com/report.ips?signature=capability") => ({
    type: "resolutionCenterMessageAttachments", id, attributes: { fileName: "report.ips", fileSize: 123, assetDeliveryState: "COMPLETE", sourceFileChecksum: "chk", downloadUrl: url, assetToken: "never-print" } });
  const draftRow = (body = "Fix ready.", atts = []) => ({ type: "resolutionCenterDraftMessages", id: "draft-1", attributes: { messageBody: body },
    relationships: { resolutionCenterMessageAttachments: { data: atts.map(({ id, type }) => ({ id, type })) } } });
  const file = att("file-1");
  let currentDraft = null, sentMsgs = [];
  const revRoutes = {
    ...apps, [`GET ${threadsPath}`]: { data: [thread] }, [`GET ${msgPath}`]: () => ({ data: sentMsgs, included: [file] }),
    [`GET ${root}/reviewRejections`]: { data: [] }, [`GET ${draftPath}`]: () => ({ data: currentDraft, included: currentDraft ? [file] : [] }),
    [`POST ${root}/resolutionCenterDraftMessages`]: (c) => { currentDraft = draftRow(c.body.attributes.messageBody, [file]); return { data: currentDraft }; },
    [`PATCH ${root}/resolutionCenterDraftMessages/draft-1`]: (c) => { currentDraft = draftRow(c.body.attributes.messageBody, [file]); return { data: currentDraft }; },
    [`DELETE ${root}/resolutionCenterDraftMessages/draft-1`]: () => { currentDraft = null; return null; },
    [`POST ${root}/resolutionCenterMessages`]: () => { sentMsgs = [{ type: "resolutionCenterMessages", id: "sent-1", attributes: { messageBody: currentDraft.attributes.messageBody }, relationships: { resolutionCenterMessageAttachments: { data: [{ type: file.type, id: file.id }] } } }]; currentDraft = null; return { data: sentMsgs[0] }; },
  };
  const createdDraft = await runWeb("edit_review_draft", { app: BUNDLE, thread: thread.id, operation: "create", message: "Reply 中文" }, revRoutes);
  const d1 = digestOf(createdDraft);
  const updatedDraft = await runWeb("edit_review_draft", { app: BUNDLE, thread: thread.id, id: "draft-1", digest: d1, operation: "update", message: "Updated" }, revRoutes);
  const d2 = digestOf(updatedDraft);
  const sentDraft = await runWeb("send_review_draft", { app: BUNDLE, thread: thread.id, id: "draft-1", digest: d2 }, revRoutes);
  assert.match(sentDraft.value.summary, /Sent App Review reply sent-1/u);
  await assert.rejects(runWeb("send_review_draft", { app: BUNDLE, thread: thread.id, id: "draft-1", digest: d2 }, revRoutes), /absent or changed/u);
  const listedAtts = await runWeb("review_attachments", { app: BUNDLE }, revRoutes);
  assert.match(listedAtts.value.summary, /file-1/u);
  assertNoSecretLeak(listedAtts.value.summary, [/signature|never-print/u]);
  assert.equal((await runWeb("review_attachment", { app: BUNDLE, thread: thread.id, id: "file-1" }, revRoutes)).value.url, file.attributes.downloadUrl);
  for (const badUrl of ["http://apple.com/log", "https://evil.test/log", "https://apple.com.evil.test/log", "https://user:secret@apple.com/log", "https://apple.com:8443/log"]) {
    const badFile = att("file-1", badUrl);
    await assert.rejects(runWeb("review_attachment", { app: BUNDLE, thread: thread.id, id: "file-1" }, {
      ...revRoutes, [`GET ${msgPath}`]: { data: [{ type: "resolutionCenterMessages", id: "m", relationships: { resolutionCenterMessageAttachments: { data: [{ type: badFile.type, id: "file-1" }] } } }], included: [badFile] },
    }), /allowed download URL/u);
  }

  // Private review setup capability: prepare, create, idempotent replay, error redaction, revoked grant.
  const reviewDetails = { contactFirstName: "Demo", contactLastName: "Reviewer", contactEmail: "demo@example.invalid", contactPhone: "+10000000000",
    demoAccountRequired: true, demoAccountName: "PRIVATE_DEMO_USER", demoAccountPassword: "PRIVATE_DEMO_PASSWORD", notes: "PRIVATE_NOTES" };
  let vault = { version: 7, connectionGeneration: "gen-1", values: { ...credentials, reviewSetup: JSON.stringify({ bundleId: BUNDLE, ...reviewDetails }) } };
  const cap = appReviewSetupCapability(async () => vault, async () => {});
  const prepSetup = await cap.prepare({ app: BUNDLE, platform: "IOS", version: "1.0.0" });
  assertNoSecretLeak(prepSetup, [/PRIVATE_|demo@example/u]);
  await assert.rejects(cap.prepare({ app: "other.example.app", platform: "IOS", version: "1.0.0" }), /bundleId must match/u);
  const rdRow = { type: "appStoreReviewDetails", id: "review-one", attributes: reviewDetails };
  let createdRd = false;
  const applied = await withApple({
    ...apps, ...versions(version("v1", "1.0.0", "PREPARE_FOR_SUBMISSION")),
    "GET /v1/appStoreVersions/v1/appStoreReviewDetail": () => ({ data: createdRd ? rdRow : null }),
    "POST /v1/appStoreReviewDetails": () => { createdRd = true; return { data: rdRow }; },
  }, () => cap.apply(prepSetup));
  assert.deepEqual(writes(applied.calls), ["POST /v1/appStoreReviewDetails"]);
  assertNoSecretLeak(applied.value, [/PRIVATE_|demo@example/u]);

  // create_app + set_privacy + privacy
  const bundleRoute = { "GET /v1/bundleIds": { data: [{ type: "bundleIds", id: "b1", attributes: { identifier: BUNDLE, name: "Example", platform: "IOS" } }] } };
  const appCreated = await run({ "GET /v1/apps": { data: [] }, ...bundleRoute, "POST /iris/v1/apps": { data: { type: "apps", id: "6760000009" } } },
    asc('create_app:com.example.app {"name":"Example","sku":"EXAMPLE","locale":"en-US"}'), keys);
  assert.equal(appCreated.calls.find((c) => c.path === "/iris/v1/apps").authorization, null);
  assert.match(appCreated.value.summary, /Apple id 6760000009/u);
  await assert.rejects(run({ ...apps }, asc('create_app:com.example.app {"name":"Example","sku":"EXAMPLE","locale":"en-US"}'), keys), /already has an app record/u);

  const privRoutes = {
    ...apps, "GET /iris/v1/appDataUsageCategories": { data: ["EMAIL_ADDRESS", "CRASH_DATA"].map((id) => ({ type: "appDataUsageCategories", id })) },
    "GET /iris/v1/appDataUsagePurposes": { data: ["APP_FUNCTIONALITY", "ANALYTICS"].map((id) => ({ type: "appDataUsagePurposes", id })) },
    [`GET /iris/v1/apps/${APP.id}/dataUsages`]: { data: [{ type: "appDataUsages", id: "u1" }] },
    "DELETE /iris/v1/appDataUsages/u1": null, "POST /iris/v1/appDataUsages": { data: { type: "appDataUsages", id: "new" } },
    [`GET /iris/v1/apps/${APP.id}/dataUsagePublishState`]: { data: { type: "appDataUsagesPublishState", id: "p1", attributes: { published: false } } },
    "PATCH /iris/v1/appDataUsagesPublishState/p1": { data: { type: "appDataUsagesPublishState", id: "p1", attributes: { published: true } } },
  };
  const privSet = await run(privRoutes, asc('set_privacy:com.example.app {"data":[{"category":"EMAIL_ADDRESS","purposes":["APP_FUNCTIONALITY","ANALYTICS"],"linked":true,"tracking":true}]}'), keys);
  assert.deepEqual(writes(privSet.calls), ["DELETE /iris/v1/appDataUsages/u1", ...Array(4).fill("POST /iris/v1/appDataUsages"), "PATCH /iris/v1/appDataUsagesPublishState/p1"]);
  const privNone = await run({ ...privRoutes, [`GET /iris/v1/apps/${APP.id}/dataUsages`]: { data: [] } }, asc('set_privacy:com.example.app {"data":[],"publish":false}'), keys);
  assert.equal(privNone.calls.find((c) => c.method === "POST").body.relationships.dataProtection.data.id, "DATA_NOT_COLLECTED");
  await assert.rejects(run({ ...privRoutes, "POST /iris/v1/appDataUsages": { status: 409, errors: [{ detail: "Conflicting answer" }] } },
    asc('set_privacy:com.example.app {"data":[{"category":"CRASH_DATA","purposes":["ANALYTICS"],"linked":false,"tracking":false}]}'), keys), /App Privacy is part way/u);

  // create_sandbox_tester + rating_reset / set_rating_reset
  const profile = { firstName: "Test", lastName: "Account", email: "sandbox@example.invalid", password: "PRIVATE_Test123!", secretQuestion: "Private question?", secretAnswer: "PRIVATE_ANSWER", birthDate: "1990-01-01", appStoreTerritory: "USA" };
  const sbKeys = { ...keys, sandboxTester: JSON.stringify(profile) };
  let made = false;
  const sbCreated = await run({ "GET /iris/v1/sandboxTesters": () => ({ data: made ? [{ type: "sandboxTesters", id: "t1", attributes: { email: profile.email } }] : [] }),
    "POST /iris/v1/sandboxTesters": () => { made = true; return { data: { type: "sandboxTesters", id: "t1", attributes: { email: profile.email } } }; } }, asc(`create_sandbox_tester:${profile.email}`), sbKeys);
  assert.deepEqual(writes(sbCreated.calls), ["POST /iris/v1/sandboxTesters"]);
  assertNoSecretLeak(sbCreated.value, [/PRIVATE_/u]);
  await refusedNoWrites({ "GET /iris/v1/sandboxTesters": { data: [] } },
    () => ACTIONS.create_sandbox_tester.execute({ credentials: sbKeys, authorizeWrite: async () => { throw new Error("revoked"); } }, { email: profile.email }), /revoked/u);

  let scheduled = false;
  const resetObj = { type: "resetRatingsRequests", id: "reset-one", attributes: {} };
  const resetRoutes = { ...apps, ...versions(version("v1", "1.0.0", "PREPARE_FOR_SUBMISSION")),
    "GET /iris/v1/appStoreVersions/v1/resetRatingsRequest": () => ({ data: scheduled ? resetObj : null }),
    "POST /iris/v1/resetRatingsRequests": () => { scheduled = true; return { data: resetObj }; },
    "DELETE /iris/v1/resetRatingsRequests/reset-one": () => { scheduled = false; return null; } };
  const rDigest = digestOf(await run(resetRoutes, asc(`rating_reset:${BUNDLE} 1.0.0`), keys));
  assert.deepEqual(writes((await run(resetRoutes, asc(`set_rating_reset:${BUNDLE} 1.0.0 on ${rDigest}`), keys)).calls), ["POST /iris/v1/resetRatingsRequests"]);
  const rDigest2 = digestOf(await run(resetRoutes, asc(`rating_reset:${BUNDLE} 1.0.0`), keys));
  assert.deepEqual(writes((await run(resetRoutes, asc(`set_rating_reset:${BUNDLE} 1.0.0 off ${rDigest2}`), keys)).calls), ["DELETE /iris/v1/resetRatingsRequests/reset-one"]);
});
