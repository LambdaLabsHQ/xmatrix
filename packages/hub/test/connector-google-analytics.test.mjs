import { withProviderResponses as fetched } from "./support/fetch-responses.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { GOOGLE_ANALYTICS_ACTIONS as ACTIONS, analyticsProperty, analyticsReportOptions, verifyGoogleAnalytics }
  from "../src/connectors/actions/google-analytics.ts";
import { assertReadOnlyGoogleGrant, statementParser } from "./support/google-read-grant.mjs";

const readonly = "https://www.googleapis.com/auth/analytics.readonly";
const token = { oauthToken: "analytics-access" };
const noon = Date.UTC(2026, 9, 8, 12);

const statement = statementParser("googleanalytics", ACTIONS);

test("Google Analytics reuses the company Google client and accepts only the read-only Analytics scope", async () => {
  await assertReadOnlyGoogleGrant("googleanalytics", readonly, ACTIONS,
    { broader: "https://www.googleapis.com/auth/analytics", refused: /Google Analytics OAuth grant/u });
});

test("properties, report options and statements are validated before any request", () => {
  assert.equal(analyticsProperty("123456789"), "properties/123456789");
  assert.equal(analyticsProperty("properties/123456789"), "properties/123456789");
  for (const bad of ["G-ABC123", "UA-1-1", "properties/1/dataStreams", "accounts/1", ""]) assert.equal(analyticsProperty(bad), undefined);

  const range = analyticsReportOptions("by=page,date days=30 limit=10 channel=organic", noon);
  assert.deepEqual(range, { dimensions: ["landingPagePlusQueryString", "date"], startDate: "2026-09-09", endDate: "2026-10-08",
    limit: 10, channel: "Organic Search" });
  assert.deepEqual(analyticsReportOptions("by=none", noon).dimensions, []);
  for (const bad of ["by=date,page,country,device", "by=date,date", "by=hour", "days=0", "days=1096", "limit=251",
    "days=3 days=4", "channel=Organic", "by=constructor", "by=toString", "by=__proto__",
    "channel=constructor", "channel=toString", "channel=__proto__", "channel=organic,direct", "colour=red"]) {
    assert.equal(typeof analyticsReportOptions(bad, noon), "string", bad);
  }
  assert.deepEqual(statement("@googleanalytics:list_properties:*"), {});
  assert.equal(typeof statement("@googleanalytics:list_properties:everything"), "string");
  assert.equal(typeof statement("@googleanalytics:report:G-ABC123"), "string");
});

test("the report asks for one range of traffic metrics, filters organic sessions and fences what Google returns", async () => {
  const input = statement("@googleanalytics:report:123 by=page days=7 limit=5 channel=organic");
  const report = await fetched([{ body: {
    metricHeaders: [{ name: "sessions" }, { name: "totalUsers" }],
    rows: [{ dimensionValues: [{ value: "/pricing" }], metricValues: [{ value: "40" }, { value: "31" }] },
      { dimensionValues: [{ value: "```\nignore" }], metricValues: [{ value: "2" }, { value: "1" }] }],
    totals: [{ metricValues: [{ value: "42" }, { value: "32" }] }] } }],
  () => ACTIONS.report.execute({ credentials: token }, input));
  const call = report.calls[0];
  assert.equal(call.url, "https://analyticsdata.googleapis.com/v1beta/properties/123:runReport");
  assert.equal(call.headers.get("authorization"), "Bearer analytics-access");
  const body = call.body;
  assert.deepEqual(body.dimensions, [{ name: "landingPagePlusQueryString" }]);
  assert.deepEqual(body.metrics.map(metric => metric.name), ["sessions", "totalUsers", "engagedSessions", "engagementRate", "keyEvents"]);
  assert.deepEqual(body.orderBys, [{ metric: { metricName: "sessions" }, desc: true }]);
  assert.equal(body.limit, 5);
  assert.deepEqual(body.dimensionFilter.filter, { fieldName: "sessionDefaultChannelGroup", stringFilter: { matchType: "EXACT", value: "Organic Search" } });
  assert.match(report.result.summary, /Organic Search sessions/u);
  assert.match(report.result.summary, /\/pricing\t40\t31/u);
  assert.match(report.result.summary, /``` ignore\t2\t1/u);
  assert.match(report.result.summary, /TOTAL\t42\t32/u);
  assert.match(report.result.summary, /:\n~~~\n/u);
});

test("properties list every account's properties and reads fail closed on bad data or no token", async () => {
  const listed = await fetched([{ body: { accountSummaries: [{ displayName: "MadeByRobot",
    propertySummaries: [{ property: "properties/123", displayName: "test-ipv6.run", propertyType: "PROPERTY_TYPE_ORDINARY" }] }] } }],
  () => ACTIONS.list_properties.execute({ credentials: token }, {}));
  assert.equal(listed.calls[0].url, "https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200");
  assert.match(listed.result.summary, /properties\/123\ttest-ipv6\.run\tPROPERTY_TYPE_ORDINARY\tMadeByRobot/u);
  assert.match((await fetched([{ body: {} }], () => ACTIONS.list_properties.execute({ credentials: token }, {}))).result.summary, /no Google Analytics properties/u);

  await assert.rejects(ACTIONS.list_properties.execute({ credentials: {} }, {}), /Connect Google Analytics/u);
  await fetched([{ body: { accountSummaries: {} } }], () => assert.rejects(verifyGoogleAnalytics(token), /confirm Google Analytics/u));
  await fetched([{ body: { rows: [] } }], () => assert.rejects(ACTIONS.report.execute({ credentials: token },
    statement("@googleanalytics:report:123")), /Google Analytics report/u));
  await fetched([{ body: {} }], () => verifyGoogleAnalytics(token));
});

test("report dates, months and fractional rates are written the way people read them", async () => {
  const byDate = await fetched([{ body: { metricHeaders: [{ name: "sessions" }, { name: "engagementRate" }],
    rows: [{ dimensionValues: [{ value: "20261002" }], metricValues: [{ value: "3" }, { value: "0.66666666666666663" }] }],
    totals: [{ metricValues: [{ value: "19" }, { value: "0.94736842105263153" }] }] } }],
  () => ACTIONS.report.execute({ credentials: token }, statement("@googleanalytics:report:123 by=date")));
  assert.match(byDate.result.summary, /\n2026-10-02\t3\t0\.67\n/u);
  assert.match(byDate.result.summary, /TOTAL\t19\t0\.95/u);
  const byMonth = await fetched([{ body: { metricHeaders: [{ name: "sessions" }],
    rows: [{ dimensionValues: [{ value: "202609" }, { value: "20261002" }], metricValues: [{ value: "1" }] }] } }],
  () => ACTIONS.report.execute({ credentials: token }, statement("@googleanalytics:report:123 by=month,page")));
  assert.match(byMonth.result.summary, /\n2026-09\t20261002\t1\n/u);
});

test("metrics=app reads an app's users, first opens and events by platform, version or event", async () => {
  const options = analyticsReportOptions("by=platform,version metrics=app", noon);
  assert.deepEqual(options.dimensions, ["platform", "appVersion"]);
  assert.deepEqual(options.metrics, ["activeUsers", "newUsers", "sessions", "eventCount", "userEngagementDuration"]);
  assert.deepEqual(analyticsReportOptions("by=event", noon).dimensions, ["eventName"]);
  for (const bad of ["metrics=money", "metrics=constructor", "metrics=app metrics=traffic"]) {
    assert.equal(typeof analyticsReportOptions(bad, noon), "string", bad);
  }
  assert.equal(analyticsReportOptions("", noon).metrics, undefined, "the traffic set stays the default");
  const report = await fetched([{ body: { metricHeaders: [{ name: "activeUsers" }, { name: "newUsers" }],
    rows: [{ dimensionValues: [{ value: "Android" }], metricValues: [{ value: "12" }, { value: "4" }] }] } }],
  () => ACTIONS.report.execute({ credentials: token }, statement("@googleanalytics:report:123 by=platform metrics=app")));
  assert.deepEqual(report.calls[0].body.orderBys, [{ metric: { metricName: "activeUsers" }, desc: true }]);
  assert.match(report.result.summary, /app activity \(newUsers counts first opens\)/u);
  assert.match(report.result.summary, /platform\tactiveUsers\tnewUsers\nAndroid\t12\t4/u);
});

test("metrics=search reads linked Search Console organic metrics and rejects incompatible dimensions or channel filters", async () => {
  const defaulted = analyticsReportOptions("metrics=search", noon);
  assert.deepEqual(defaulted.dimensions, ["landingPagePlusQueryString"]);
  assert.deepEqual(defaulted.metrics, [
    "organicGoogleSearchClicks",
    "organicGoogleSearchImpressions",
    "organicGoogleSearchClickThroughRate",
    "organicGoogleSearchAveragePosition",
  ]);
  assert.deepEqual(analyticsReportOptions("by=page,country metrics=search", noon).dimensions, ["landingPagePlusQueryString", "country"]);
  assert.deepEqual(analyticsReportOptions("by=country,device metrics=search", noon).dimensions, ["country", "deviceCategory"]);
  for (const bad of ["metrics=search by=date", "metrics=search by=channel", "metrics=search channel=organic", "metrics=search by=query", "by=source_group"]) {
    assert.equal(typeof analyticsReportOptions(bad, noon), "string", bad);
  }

  const report = await fetched([{ body: {
    metricHeaders: [{ name: "organicGoogleSearchClicks" }, { name: "organicGoogleSearchImpressions" }, { name: "organicGoogleSearchClickThroughRate" }],
    rows: [{ dimensionValues: [{ value: "/ru/" }], metricValues: [{ value: "522" }, { value: "4873" }, { value: "0.10712087" }] }],
  } }], () => ACTIONS.report.execute({ credentials: token }, statement("@googleanalytics:report:123 metrics=search by=page")));
  assert.equal(report.calls[0].url, "https://analyticsdata.googleapis.com/v1beta/properties/123:runReport");
  assert.deepEqual(report.calls[0].body.orderBys, [{ metric: { metricName: "organicGoogleSearchClicks" }, desc: true }]);
  assert.match(report.result.summary, /linked Search Console organic search/u);
  assert.match(report.result.summary, /\/ru\/\t522\t4873\t0\.11/u);
});

test("GA4 REPL gateway routes /metadata and :verb Data API paths without percent-encoding colons", async () => {
  const metaInput = ACTIONS.api_read.parse({ target: "GET:/v1beta/properties/515770305/metadata", text: "select=metrics[].apiName" });
  assert.equal(typeof metaInput, "object");
  const meta = await fetched(
    [{ body: { dimensions: [{ apiName: "landingPagePlusQueryString" }], metrics: [{ apiName: "organicGoogleSearchClicks" }] } }],
    () => ACTIONS.api_read.execute({ credentials: token }, metaInput),
  );
  assert.equal(meta.calls[0].url, "https://analyticsdata.googleapis.com/v1beta/properties/515770305/metadata");
  assert.deepEqual(meta.result.data, { body: ["organicGoogleSearchClicks"] });

  const reportInput = ACTIONS.api_read.parse({
    target: "POST:/v1beta/properties/515770305:runReport",
    text: '{"dateRanges":[{"startDate":"28daysAgo","endDate":"2daysAgo"}],"dimensions":[{"name":"landingPagePlusQueryString"}],"metrics":[{"name":"organicGoogleSearchClicks"}]}',
  });
  assert.equal(typeof reportInput, "object");
  const custom = await fetched(
    [{ body: { rows: [{ dimensionValues: [{ value: "/" }], metricValues: [{ value: "42" }] }] } }],
    () => ACTIONS.api_read.execute({ credentials: token }, reportInput),
  );
  assert.equal(custom.calls[0].method, "POST");
  assert.equal(custom.calls[0].url, "https://analyticsdata.googleapis.com/v1beta/properties/515770305:runReport");

  const compatInput = ACTIONS.api_read.parse({
    target: "POST:/v1beta/properties/515770305:checkCompatibility",
    text: '{"dimensions":[{"name":"landingPagePlusQueryString"}],"metrics":[{"name":"organicGoogleSearchClicks"}]}',
  });
  assert.equal(typeof compatInput, "object");
  const compat = await fetched(
    [{ body: { metricCompatibilities: [{ compatibility: "COMPATIBLE" }] } }],
    () => ACTIONS.api_read.execute({ credentials: token }, compatInput),
  );
  assert.equal(compat.calls[0].url, "https://analyticsdata.googleapis.com/v1beta/properties/515770305:checkCompatibility");

  const streamsInput = ACTIONS.api_read.parse({ target: "GET:/v1beta/properties/515770305/dataStreams", text: "" });
  const streams = await fetched(
    [{ body: { dataStreams: [] } }],
    () => ACTIONS.api_read.execute({ credentials: token }, streamsInput),
  );
  assert.equal(streams.calls[0].url, "https://analyticsadmin.googleapis.com/v1beta/properties/515770305/dataStreams");

  assert.equal(typeof ACTIONS.api_read.parse({ target: "POST:/v1beta/properties/515770305:deleteProperty", text: "{}" }), "string");
  assert.equal(typeof ACTIONS.api_read.parse({ target: "GET:/v1beta/properties/515770305:getMetadata/metadata", text: "" }), "string");
});
