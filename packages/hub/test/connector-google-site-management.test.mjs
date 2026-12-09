import assert from "node:assert/strict";
import { test } from "node:test";
import { withProviderResponses as fetched } from "./support/fetch-responses.mjs";
import { GOOGLE_SEARCH_CONSOLE_ACTIONS as actions, searchAnalyticsOptions } from "../src/connectors/actions/google-search-console.ts";
import { actionRefusal } from "../src/connectors/connector-commands.ts";

const credentials = { oauthToken: "test-access", oauthScopes: "https://www.googleapis.com/auth/webmasters https://www.googleapis.com/auth/siteverification" };
const property = "sc-domain:example.com";
const encodedProperty = "sc-domain%3Aexample.com";
const resource = { id: "http://example.com/", site: { type: "INET_DOMAIN", identifier: "example.com" }, owners: ["owner@example.com"] };
const parse = (id, target, text = "") => {
  const res = actions[id].parse({ target, text });
  assert.equal(typeof res, "object", String(res));
  return res;
};

test("property, sitemap, and site verification management run through the Search Console REPL gateway", async () => {
  const planAdd = await fetched([{ status: 404, body: { error: { message: "not found" } } }],
    () => actions.api_plan.execute({ credentials }, parse("api_plan", `PUT:/webmasters/v3/sites/${encodedProperty}`, 'intent="Add property"')));
  const digest = planAdd.result.data.digest;
  assert.match(digest, /^[a-f0-9]{64}$/u);

  const added = await fetched([{ status: 404, body: {} }, { status: 204, raw: null }],
    () => actions.api_write.execute({ credentials }, parse("api_write", `PUT:/webmasters/v3/sites/${encodedProperty}`, `digest=${digest} intent="Add property"`)));
  assert.equal(added.calls[1].method, "PUT");
  assert.equal(added.calls[1].url, "https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Aexample.com");

  const platformRead = await fetched([{ body: { siteUrl: "sc-creator-profile:tiktok.com/user/xyz", permissionLevel: "siteOwner", platformProperty: { platform: "tiktok", handle: "@xyz" } } }],
    () => actions.api_read.execute({ credentials }, parse("api_read", "/webmasters/v3/sites/sc-creator-profile%3Atiktok.com%2Fuser%2Fxyz")));
  assert.equal(platformRead.calls[0].url, "https://www.googleapis.com/webmasters/v3/sites/sc-creator-profile%3Atiktok.com%2Fuser%2Fxyz");
  assert.equal(platformRead.result.data.body.platformProperty.handle, "@xyz");

  const token = await fetched([{ body: { method: "DNS_TXT", token: "google-site-verification=public-record" } }],
    () => actions.api_read.execute({ credentials }, parse("api_read", "POST:/siteVerification/v1/token",
      '{"site":{"type":"INET_DOMAIN","identifier":"example.com"},"verificationMethod":"DNS_TXT"}')));
  assert.equal(token.calls[0].url, "https://www.googleapis.com/siteVerification/v1/token");
  assert.equal(token.calls[0].method, "POST");
  assert.match(token.result.summary, /google-site-verification=public-record/u);

  const listed = await fetched([{ body: { items: [resource] } }],
    () => actions.api_read.execute({ credentials }, parse("api_read", "/siteVerification/v1/webResource")));
  assert.equal(listed.calls[0].url, "https://www.googleapis.com/siteVerification/v1/webResource");
  assert.match(listed.result.summary, /owner@example.com/u);
});

test("verification routes refuse legacy grants without siteverification scope and surface typed Google ErrorInfo", async () => {
  for (const old of [{ oauthToken: "old" }, { oauthToken: "old", oauthScopes: "https://www.googleapis.com/auth/webmasters" }]) {
    const result = await fetched([], () => assert.rejects(
      actions.api_read.execute({ credentials: old }, parse("api_read", "/siteVerification/v1/webResource")), /Reconnect/u));
    assert.equal(result.calls.length, 0);
  }
  const error = { status: "PERMISSION_DENIED", message: "private-access-token must not be repeated", details: [
    { "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "SERVICE_DISABLED", metadata: {
      service: "siteverification.googleapis.com", consumer: "projects/123456789", activationUrl: "https://example.com/private-access-token" } },
  ] };
  await fetched([{ status: 403, body: { error } }], () => assert.rejects(
    actions.api_read.execute({ credentials }, parse("api_read", "/siteVerification/v1/webResource")), failure => {
      assert.match(failure.message, /SERVICE_DISABLED/u);
      assert.match(failure.message, /API=siteverification\.googleapis\.com/u);
      assert.doesNotMatch(failure.message, /private-access-token|example\.com/u);
      return true;
    }));
  assert.equal(actions.api_write.effect, "write");
  assert.match(actionRefusal({ actionId: "api_write", mode: "deny" }), /denied/u);
});

test("advanced analytics passes through Google fields within Hub bounds and omits missing position", async () => {
  const options = { startDate: "2026-10-01", endDate: "2026-10-05", dimensions: ["query", "page", "country", "device"], rowLimit: 50,
    startRow: 250, type: "web", aggregationType: "auto", dataState: "all",
    dimensionFilterGroups: [{ groupType: "and", filters: [{ dimension: "query", operator: "contains", expression: "pixel art" }] }] };
  const result = await fetched([{ body: { rows: [], metadata: { first_incomplete_date: "2026-10-05" } } }],
    () => actions.query.execute({ credentials }, parse("query", property, JSON.stringify(options))));
  assert.deepEqual(result.calls[0].body, options);
  assert.match(result.result.summary, /Next startRow: 250/u);
  assert.match(result.result.summary, /first_incomplete_date/u);
  assert.match(result.result.summary, /dataState=all/u);

  const aiQuery = { startDate: "2026-11-01", endDate: "2026-11-30", type: "webMultimodal", scope: "generativeAi", dimensions: ["page"],
    dimensionFilterGroups: [{ filterLists: [{ dimension: "country", expressions: ["usa"] }] }], futureGoogleField: { mode: "test" } };
  const platformId = "sc-creator-profile:youtube.com/channel/UC123";
  const aiResult = await fetched([{ body: { rows: [{ keys: ["https://youtube.com/watch?v=1"], clicks: 12, impressions: 400, ctr: 0.03 }], responseAggregationType: "byPage" } }],
    () => actions.query.execute({ credentials }, parse("query", platformId, JSON.stringify(aiQuery))));
  assert.equal(aiResult.calls[0].url, "https://www.googleapis.com/webmasters/v3/sites/sc-creator-profile%3Ayoutube.com%2Fchannel%2FUC123/searchAnalytics/query");
  assert.deepEqual(aiResult.calls[0].body, { ...aiQuery, rowLimit: 25 });
  assert.match(aiResult.result.summary, /webMultimodal, scope=generativeAi/u);
  assert.match(aiResult.result.summary, /https:\/\/youtube\.com\/watch\?v=1\t12\t400\t3\.00%\t-/u);

  const large = await fetched([{ body: { rows: Array.from({ length: 50 }, () => ({ keys: Array(4).fill("x".repeat(300)), clicks: 1 })) } }],
    () => actions.query.execute({ credentials }, parse("query", property, JSON.stringify(options))));
  assert.ok(large.result.summary.length < 17_000);
  assert.match(large.result.summary, /Output truncated at 16000 characters/u);
  assert.equal(searchAnalyticsOptions("days=1", Date.UTC(2026, 9, 7, 1)).endDate, "2026-10-06");
  for (const changes of [{ startDate: "2026-02-30" }, { endDate: "2026-09-30" }, { startRow: -1 }, { rowLimit: 251 },
    { dimensions: ["query", "query"] }, { type: 123 }, { scope: "" }]) {
    assert.equal(typeof searchAnalyticsOptions(JSON.stringify({ ...options, ...changes })), "string");
  }
  assert.equal(typeof searchAnalyticsOptions('{"startDate":"2026-10-01","endDate":"2026-10-05","__proto__":{}}'), "string");

  const input = parse("inspect_url", property, "https://example.com/page language=zh-CN");
  const inspected = await fetched([{ body: { inspectionResult: { indexStatusResult: { verdict: "PASS" },
    richResultsResult: { detectedItems: [{ richResultType: "Product" }] } } } }], () => actions.inspect_url.execute({ credentials }, input));
  assert.equal(inspected.calls[0].body.languageCode, "zh-CN");
  assert.match(inspected.result.summary, /richResultsResult/u);
});
