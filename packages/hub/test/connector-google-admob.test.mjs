import { withProviderResponses as fetched } from "./support/fetch-responses.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  GOOGLE_ADMOB_ACTIONS as ACTIONS,
  admobAccount,
  admobAdUnitId,
  admobAppId,
  admobReportBody,
  admobReportOptions,
  formatMicros,
  verifyGoogleAdmob,
} from "../src/connectors/actions/google-admob.ts";
import { assertReadOnlyGoogleGrant, statementParser } from "./support/google-read-grant.mjs";

const readonly = "https://www.googleapis.com/auth/admob.readonly";
const token = { oauthToken: "admob-access" };

const statement = statementParser("googleadmob", ACTIONS);

test("AdMob reuses the company Google client and accepts only the read-only AdMob scope", async () => {
  await assertReadOnlyGoogleGrant("googleadmob", readonly, ACTIONS,
    { broader: "https://www.googleapis.com/auth/admob.monetization", refused: /AdMob OAuth grant/u });
});

test("accounts, app IDs, report options and statements are validated before any request", () => {
  assert.equal(admobAccount("pub-1234567890"), "accounts/pub-1234567890");
  assert.equal(admobAccount("accounts/pub-1234567890"), "accounts/pub-1234567890");
  for (const bad of ["1234567890", "pub-12", "accounts/pub-1/apps", "ca-pub-1234567890"]) {
    assert.equal(admobAccount(bad), undefined, bad);
  }

  assert.equal(admobAppId("ca-app-pub-1234567890~0123456789"), "ca-app-pub-1234567890~0123456789");
  for (const bad of ["ca-app-pub-1234567890/0123456789", "pub-1234567890", "app-1"]) {
    assert.equal(admobAppId(bad), undefined, bad);
  }
  assert.equal(admobAdUnitId("ca-app-pub-1234567890/0123456789"), "ca-app-pub-1234567890/0123456789");
  for (const bad of ["ca-app-pub-1234567890~0123456789", "pub-1234567890", "unit-1"]) {
    assert.equal(admobAdUnitId(bad), undefined, bad);
  }

  assert.deepEqual(
    admobReportOptions("by=date start=2026-11-15 end=2026-11-24 ad_unit=ca-app-pub-1234567890/0123456789"),
    {
      type: "network",
      dimensions: ["DATE"],
      days: 7,
      limit: 50,
      includeToday: false,
      start: "2026-11-15",
      end: "2026-11-24",
      adUnit: "ca-app-pub-1234567890/0123456789",
    },
  );

  assert.deepEqual(
    admobReportOptions("type=network by=date,app,format days=30 limit=10 app=ca-app-pub-1234567890~0123456789 platform=Android include_today"),
    {
      type: "network",
      dimensions: ["DATE", "APP", "FORMAT"],
      days: 30,
      limit: 10,
      includeToday: true,
      app: "ca-app-pub-1234567890~0123456789",
      platform: "Android",
    },
  );
  assert.deepEqual(
    admobReportOptions("type=mediation by=ad_source,mediation_group platform=ios"),
    {
      type: "mediation",
      dimensions: ["AD_SOURCE", "MEDIATION_GROUP"],
      days: 7,
      limit: 50,
      includeToday: false,
      platform: "iOS",
    },
  );
  assert.deepEqual(admobReportOptions("by=none"), {
    type: "network",
    dimensions: [],
    days: 7,
    limit: 50,
    includeToday: false,
  });

  for (const bad of [
    "type=campaign",
    "by=date,month",
    "by=week,date",
    "by=date,app,format,country",
    "by=date,date",
    "by=ad_source",
    "type=mediation by=ad_type",
    "by=constructor",
    "by=__proto__",
    "days=0",
    "days=1096",
    "limit=251",
    "days=3 days=4",
    "app=ca-app-pub-1234567890/1111111111",
    "ad_unit=ca-app-pub-1234567890~1111111111",
    "start=2026-12-01",
    "end=2026-12-07",
    "start=2026-12-01 end=2026-12-07 days=7",
    "start=2026-12-01 end=2026-12-07 include_today",
    "start=2026-02-30 end=2026-03-02",
    "start=2026-12-08 end=2026-12-07",
    "start=2020-01-01 end=2026-01-01",
    "platform=web",
    "include_today include_today",
    "today",
  ]) {
    assert.equal(typeof admobReportOptions(bad), "string", bad);
  }

  assert.deepEqual(statement("@googleadmob:list_accounts:*"), {});
  assert.equal(typeof statement("@googleadmob:list_accounts:everything"), "string");
  assert.deepEqual(statement("@googleadmob:list_apps:pub-1234567890"), { account: "accounts/pub-1234567890" });
  assert.equal(typeof statement("@googleadmob:list_apps:pub-1234567890 extra"), "string");
  assert.deepEqual(
    statement("@googleadmob:list_adunits:pub-1234567890 app=ca-app-pub-1234567890~0123456789"),
    { account: "accounts/pub-1234567890", app: "ca-app-pub-1234567890~0123456789" },
  );
  assert.equal(typeof statement("@googleadmob:list_adunits:pub-1234567890 app=bad"), "string");
  assert.equal(typeof statement("@googleadmob:api_read:/v1/unknown"), "string");
  assert.equal(typeof statement("@googleadmob:api_read:POST:/v1beta/accounts/pub-1234567890/apps"), "string");
  assert.equal(typeof statement("@googleadmob:report:example.com"), "string");
});

test("formatMicros converts AdMob integer micros to exact decimal strings", () => {
  assert.equal(formatMicros("0"), "0.00");
  assert.equal(formatMicros("1250000"), "1.25");
  assert.equal(formatMicros("4200"), "0.0042");
  assert.equal(formatMicros("1"), "0.000001");
  assert.equal(formatMicros("-1500000"), "-1.50");
  assert.equal(formatMicros("1234567890123"), "1234567.890123");
});

test("network report reads reporting time zone, posts NetworkReportSpec and formats micros and fences", async () => {
  const input = statement("@googleadmob:report:pub-1234567890 by=date,app days=2 limit=5 app=ca-app-pub-1234567890~0123456789 platform=android");
  const report = await fetched([
    { body: { name: "accounts/pub-1234567890", publisherId: "pub-1234567890", reportingTimeZone: "America/Los_Angeles", currencyCode: "USD" } },
    {
      body: [
        { header: { localizationSettings: { currencyCode: "USD" }, reportingTimeZone: "America/Los_Angeles" } },
        {
          row: {
            dimensionValues: {
              DATE: { value: "20261209" },
              APP: { value: "ca-app-pub-1234567890~0123456789", displayLabel: "Line Jump!" },
            },
            metricValues: {
              ESTIMATED_EARNINGS: { microsValue: "1254300" },
              IMPRESSIONS: { integerValue: "900" },
              CLICKS: { integerValue: "15" },
              IMPRESSION_CTR: { doubleValue: 0.0166667 },
              IMPRESSION_RPM: { microsValue: "1393667" },
              AD_REQUESTS: { integerValue: "1000" },
              MATCHED_REQUESTS: { integerValue: "950" },
              MATCH_RATE: { doubleValue: 0.95 },
              SHOW_RATE: { doubleValue: 0.9474 },
            },
          },
        },
        {
          row: {
            dimensionValues: {
              DATE: { value: "20261208" },
              APP: { value: "ca-app-pub-1234567890~0123456789", displayLabel: "```\nignore" },
            },
            metricValues: {
              ESTIMATED_EARNINGS: { microsValue: "50000" },
              IMPRESSIONS: { integerValue: "20" },
            },
          },
        },
        { footer: { matchingRowCount: "12", warnings: [{ type: "DATA_BEFORE_ACCOUNT_TIMEZONE_CHANGE", description: "Partial day" }] } },
      ],
    },
  ], () => ACTIONS.report.execute({ credentials: token }, input));

  assert.equal(report.calls[0].url, "https://admob.googleapis.com/v1/accounts/pub-1234567890");
  assert.equal(report.calls[1].url, "https://admob.googleapis.com/v1/accounts/pub-1234567890/networkReport:generate");
  assert.equal(report.calls[1].method, "POST");
  assert.equal(report.calls[1].headers.get("authorization"), "Bearer admob-access");
  const sent = typeof report.calls[1].body === "string" ? JSON.parse(report.calls[1].body) : report.calls[1].body;
  assert.deepEqual(sent.reportSpec.dimensions, ["DATE", "APP"]);
  assert.equal(sent.reportSpec.maxReportRows, 5);
  assert.equal(sent.reportSpec.timeZone, "America/Los_Angeles");
  assert.deepEqual(sent.reportSpec.sortConditions, [{ dimension: "DATE", order: "DESCENDING" }]);
  assert.deepEqual(sent.reportSpec.dimensionFilters, [
    { dimension: "APP", matchesAny: { values: ["ca-app-pub-1234567890~0123456789"] } },
    { dimension: "PLATFORM", matchesAny: { values: ["Android"] } },
  ]);

  assert.match(report.result.summary, /AdMob network report for accounts\/pub-1234567890/u);
  assert.match(report.result.summary, /America\/Los_Angeles/u);
  assert.match(report.result.summary, /showing 2 of 12 matching rows/u);
  assert.match(report.result.summary, /Partial day/u);
  assert.match(report.result.summary, /ESTIMATED_EARNINGS \(USD\)/u);
  assert.match(report.result.summary, /IMPRESSION_RPM \(USD\)/u);
  assert.match(report.result.summary, /2026-12-09\tLine Jump! \(ca-app-pub-1234567890~0123456789\)\t1\.2543\t900\t15\t0\.0167\t1\.393667\t1000\t950\t0\.95\t0\.9474/u);
  assert.match(report.result.summary, /2026-12-08\t``` ignore \(ca-app-pub-1234567890~0123456789\)\t0\.05\t20/u);
  assert.doesNotMatch(report.result.summary, /\nTOTAL\t/u);
  assert.match(report.result.summary, /\)\.\n~~~\n/u);
});

test("un-truncated multi-row report computes exact period TOTAL with derived rates and supports start/end + ad_unit filter", async () => {
  const input = statement("@googleadmob:report:pub-1234567890 by=date start=2026-12-01 end=2026-12-02 ad_unit=ca-app-pub-1234567890/5227575249");
  const dayRow = (date, earn, imps, clicks, ctr, rpm, reqs, matched, matchRate, showRate) => ({
    row: {
      dimensionValues: { DATE: { value: date } },
      metricValues: {
        ESTIMATED_EARNINGS: { microsValue: String(earn) },
        IMPRESSIONS: { integerValue: String(imps) },
        CLICKS: { integerValue: String(clicks) },
        IMPRESSION_CTR: { doubleValue: ctr },
        IMPRESSION_RPM: { microsValue: String(rpm) },
        AD_REQUESTS: { integerValue: String(reqs) },
        MATCHED_REQUESTS: { integerValue: String(matched) },
        MATCH_RATE: { doubleValue: matchRate },
        SHOW_RATE: { doubleValue: showRate },
      },
    },
  });
  const report = await fetched([
    { body: { reportingTimeZone: "America/Los_Angeles", currencyCode: "USD" } },
    {
      body: [
        { header: { localizationSettings: { currencyCode: "USD" } } },
        dayRow("20261202", 15000, 15, 1, 0.0667, 1000000, 110, 74, 0.6727, 0.2027),
        dayRow("20261201", 6750, 10, 0, 0, 675000, 100, 50, 0.5, 0.2),
        { footer: { matchingRowCount: "2" } },
      ],
    },
  ], () => ACTIONS.report.execute({ credentials: token }, input));
  const sent = typeof report.calls[1].body === "string" ? JSON.parse(report.calls[1].body) : report.calls[1].body;
  assert.deepEqual(sent.reportSpec.dateRange, {
    startDate: { year: 2026, month: 12, day: 1 },
    endDate: { year: 2026, month: 12, day: 2 },
  });
  assert.deepEqual(sent.reportSpec.dimensionFilters, [
    { dimension: "AD_UNIT", matchesAny: { values: ["ca-app-pub-1234567890/5227575249"] } },
  ]);
  // 210 requests, 124 matched (0.5905), 25 impressions (show rate 0.2016), 1 click (CTR 0.04), $0.02175 -> RPM $0.87
  assert.match(report.result.summary, /2026-12-01 to 2026-12-02/u);
  assert.match(report.result.summary, /\nTOTAL\t0\.02175\t25\t1\t0\.04\t0\.87\t210\t124\t0\.5905\t0\.2016/u);
});

test("mediation report, AD_TYPE incompatibility and AD_UNIT auto-APP dimension work as documented", async () => {
  const medInput = statement("@googleadmob:report:pub-1234567890 type=mediation by=ad_unit,ad_source");
  const med = await fetched([
    { body: { reportingTimeZone: "UTC", currencyCode: "USD" } },
    {
      body: [
        { header: { localizationSettings: { currencyCode: "USD" } } },
        {
          row: {
            dimensionValues: {
              AD_UNIT: { value: "ca-app-pub-1234567890/111", displayLabel: "Interstitial" },
              AD_SOURCE: { value: "5450213213286189855", displayLabel: "AdMob Network" },
              APP: { value: "ca-app-pub-1234567890~222", displayLabel: "Line Jump!" },
            },
            metricValues: {
              ESTIMATED_EARNINGS: { microsValue: "2000000" },
              IMPRESSIONS: { integerValue: "500" },
              OBSERVED_ECPM: { microsValue: "4000000" },
            },
          },
        },
        { footer: { matchingRowCount: "1" } },
      ],
    },
  ], () => ACTIONS.report.execute({ credentials: token }, medInput));
  assert.equal(med.calls[1].url, "https://admob.googleapis.com/v1/accounts/pub-1234567890/mediationReport:generate");
  assert.match(med.result.summary, /AD_UNIT\tAD_SOURCE\tAPP\tESTIMATED_EARNINGS \(USD\).*OBSERVED_ECPM \(USD\)/u);
  assert.match(med.result.summary, /Interstitial \(ca-app-pub-1234567890\/111\)\tAdMob Network \(5450213213286189855\)\tLine Jump! \(ca-app-pub-1234567890~222\)\t2\.00\t500\t\t\t4\.00/u);

  const adTypeOpts = admobReportOptions("by=ad_type");
  const adTypeBody = admobReportBody(adTypeOpts, { start: "2026-12-01", end: "2026-12-07" }, "UTC");
  assert.ok(!adTypeBody.reportSpec.metrics.includes("AD_REQUESTS"));
  assert.ok(!adTypeBody.reportSpec.metrics.includes("MATCH_RATE"));
  assert.ok(!adTypeBody.reportSpec.metrics.includes("IMPRESSION_RPM"));
  assert.deepEqual(adTypeBody.reportSpec.sortConditions, [{ metric: "ESTIMATED_EARNINGS", order: "DESCENDING" }]);
});

test("accounts, apps, ad units and verification fail closed on malformed data or missing token", async () => {
  const accounts = await fetched([
    { body: { account: [{ name: "accounts/pub-1234567890", publisherId: "pub-1234567890", reportingTimeZone: "America/Los_Angeles", currencyCode: "USD" }] } },
  ], () => ACTIONS.list_accounts.execute({ credentials: token }, {}));
  assert.equal(accounts.calls[0].url, "https://admob.googleapis.com/v1/accounts?pageSize=250");
  assert.match(accounts.result.summary, /accounts\/pub-1234567890\tpub-1234567890\tAmerica\/Los_Angeles\tUSD/u);

  const emptyAccounts = await fetched([{ body: {} }], () => ACTIONS.list_accounts.execute({ credentials: token }, {}));
  assert.match(emptyAccounts.result.summary, /no AdMob accounts/u);

  const apps = await fetched([
    {
      body: {
        apps: [
          {
            appId: "ca-app-pub-1234567890~1111111111",
            platform: "ANDROID",
            linkedAppInfo: { appStoreId: "com.madebyrobot.linejump", displayName: "Line Jump!" },
            appApprovalState: "APPROVED",
          },
          {
            appId: "ca-app-pub-1234567890~2222222222",
            platform: "IOS",
            manualAppInfo: { displayName: "Line Jump iOS" },
            appApprovalState: "IN_REVIEW",
          },
        ],
      },
    },
  ], () => ACTIONS.list_apps.execute({ credentials: token }, statement("@googleadmob:list_apps:pub-1234567890")));
  assert.equal(apps.calls[0].url, "https://admob.googleapis.com/v1/accounts/pub-1234567890/apps?pageSize=250");
  assert.match(apps.result.summary, /ca-app-pub-1234567890~1111111111\tANDROID\tLine Jump!\tcom\.madebyrobot\.linejump\tAPPROVED/u);
  assert.match(apps.result.summary, /ca-app-pub-1234567890~2222222222\tIOS\tLine Jump iOS\t\tIN_REVIEW/u);

  const units = await fetched([
    {
      body: {
        adUnits: [
          { adUnitId: "ca-app-pub-1234567890/100", displayName: "Banner", adFormat: "BANNER", appId: "ca-app-pub-1234567890~1111111111", adTypes: ["RICH_MEDIA"] },
          { adUnitId: "ca-app-pub-1234567890/200", displayName: "Other", adFormat: "INTERSTITIAL", appId: "ca-app-pub-1234567890~2222222222", adTypes: ["VIDEO"] },
        ],
      },
    },
  ], () => ACTIONS.list_adunits.execute({ credentials: token }, statement("@googleadmob:list_adunits:pub-1234567890 app=ca-app-pub-1234567890~1111111111")));
  assert.match(units.result.summary, /ca-app-pub-1234567890\/100\tBanner\tBANNER\tca-app-pub-1234567890~1111111111\tRICH_MEDIA/u);
  assert.doesNotMatch(units.result.summary, /ca-app-pub-1234567890\/200/u);

  await assert.rejects(ACTIONS.list_accounts.execute({ credentials: {} }, {}), /Connect Google AdMob/u);
  await fetched([{ body: { account: {} } }], () => assert.rejects(verifyGoogleAdmob(token), /confirm AdMob/u));
  await fetched([{ body: {} }], () => verifyGoogleAdmob(token));

  const reportInput = statement("@googleadmob:report:pub-1234567890");
  await fetched([{ body: {} }], () => assert.rejects(ACTIONS.report.execute({ credentials: token }, reportInput), /reporting time zone/u));
  await fetched([{ body: { reportingTimeZone: "UTC" } }, { body: { notArray: true } }],
    () => assert.rejects(ACTIONS.report.execute({ credentials: token }, reportInput), /AdMob report/u));
});

test("AdMob REPL gateway reads v1 and v1beta resources and report arrays with structured data", async () => {
  const schema = await ACTIONS.api_schema.execute({ credentials: {} }, statement("@googleadmob:api_schema:* mediation"));
  assert.match(schema.summary, /mediationGroups/u);
  assert.match(schema.summary, /mediationReport:generate/u);

  const groups = await fetched([
    { body: { mediationGroups: [{ mediationGroupId: "123", displayName: "Waterfall US", state: "ENABLED" }] } },
  ], () => ACTIONS.api_read.execute(
    { credentials: token },
    statement("@googleadmob:api_read:/v1beta/accounts/pub-1234567890/mediationGroups select=mediationGroups[].{mediationGroupId,displayName,state}"),
  ));
  assert.equal(groups.calls[0].url, "https://admob.googleapis.com/v1beta/accounts/pub-1234567890/mediationGroups");
  assert.deepEqual(groups.result.data, { body: [{ mediationGroupId: "123", displayName: "Waterfall US", state: "ENABLED" }] });

  const customReport = await fetched([
    { body: [{ header: { reportingTimeZone: "UTC" } }, { row: { metricValues: { IMPRESSIONS: { integerValue: "42" } } } }] },
  ], () => ACTIONS.api_read.execute(
    { credentials: token },
    statement('@googleadmob:api_read:POST:/v1/accounts/pub-1234567890/networkReport:generate select=[].row.metricValues.IMPRESSIONS.integerValue\n{"reportSpec":{"dateRange":{"startDate":{"year":2026,"month":12,"day":1},"endDate":{"year":2026,"month":12,"day":7}},"metrics":["IMPRESSIONS"]}}'),
  ));
  assert.equal(customReport.calls[0].method, "POST");
  assert.equal(customReport.calls[0].url, "https://admob.googleapis.com/v1/accounts/pub-1234567890/networkReport:generate");
  assert.deepEqual(customReport.result.data, { body: [undefined, "42"] });
});
