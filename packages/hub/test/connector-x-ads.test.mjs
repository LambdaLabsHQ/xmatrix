import assert from "node:assert/strict";
import { test } from "node:test";
import { X_ACTIONS } from "../src/connectors/actions/x.ts";
import { createXAdsActions } from "../src/connectors/actions/x-ads.ts";
import { allowedAdsPath } from "../src/connectors/x-api.ts";

const hq = { id: "2099857942833229824", username: "xMatrix_hq", generation: "hq-grant-1" };

function adsFixture(handler) {
  const calls = [];
  let connected = [{ ...hq }];
  const context = {
    credentials: {},
    x: {
      accounts: async () => connected,
      request: async () => { throw new Error("ordinary /2 request should not be called by X Ads actions"); },
      adsRequest: async (account, method, path) => {
        calls.push({ account, method, path });
        return handler(path, account, method);
      },
    },
  };
  return { context, calls, connect: values => { connected = values; } };
}

function parse(action, target, text = "") {
  const parsed = X_ACTIONS[action].parse({ target, text });
  assert.equal(typeof parsed, "object", typeof parsed === "string" ? parsed : "");
  return parsed;
}

test("allowedAdsPath restricts X Ads API calls to read-only v12 allowlisted endpoints", () => {
  assert.equal(allowedAdsPath("GET", "/12/accounts?count=50"), true);
  assert.equal(allowedAdsPath("GET", "/12/accounts/18ce55xxmpl/campaigns?with_deleted=false&count=50"), true);
  assert.equal(allowedAdsPath("GET", "/12/accounts/18ce55xxmpl/line_items?with_deleted=false&count=20"), true);
  assert.equal(allowedAdsPath("GET", "/12/accounts/18ce55xxmpl/funding_instruments?with_deleted=false&count=50"), true);
  assert.equal(
    allowedAdsPath(
      "GET",
      "/12/stats/accounts/18ce55xxmpl?entity=CAMPAIGN&entity_ids=43407994,43419996&start_time=2026-12-11T00%3A00%3A00Z&end_time=2026-12-18T00%3A00%3A00Z&granularity=TOTAL&placement=ALL_ON_TWITTER&metric_groups=ENGAGEMENT,BILLING,VIDEO",
    ),
    true,
  );
  for (const badPath of [
    "/12/accounts/18ce55xxmpl/campaigns",
    "/12/accounts/../other/campaigns?with_deleted=false&count=10",
    "/12/accounts/18ce55xxmpl/campaigns?with_deleted=false&count=999",
    "/12/accounts/18ce55xxmpl/cards/website",
    "/2/tweets",
  ]) {
    assert.equal(allowedAdsPath("GET", badPath), false, badPath);
  }
  assert.equal(allowedAdsPath("POST", "/12/accounts/18ce55xxmpl/campaigns?with_deleted=false&count=10"), false);
});

test("ads_accounts, ads_campaigns, and ads_funding format read-only X Ads v12 responses and reject malformed inputs", async () => {
  for (const [action, target, text] of [
    ["ads_accounts", "*", ""],
    ["ads_accounts", "@xMatrix_hq", "extra"],
    ["ads_campaigns", "@xMatrix_hq", ""],
    ["ads_campaigns", "@xMatrix_hq/bad-id!", ""],
    ["ads_campaigns", "@xMatrix_hq/18ce55xxmpl", "limit=99"],
    ["ads_funding", "@xMatrix_hq/18ce55xxmpl", "with_deleted=maybe"],
    ["ads_stats", "@xMatrix_hq/18ce55xxmpl", "days=8"],
    ["ads_stats", "@xMatrix_hq/18ce55xxmpl", "entity=PROMOTED_TWEET"],
    ["ads_stats", "@xMatrix_hq/18ce55xxmpl", "end=2026-12-18T00:00:00Z"],
    ["ads_stats", "@xMatrix_hq/18ce55xxmpl", "start=2026-12-01T00:00:00Z end=2026-12-18T00:00:00Z"],
    ["ads_stats", "@xMatrix_hq/18ce55xxmpl", `ids=${Array.from({ length: 21 }, (_, i) => `c${i}`).join(",")}`],
  ]) {
    assert.equal(typeof X_ACTIONS[action].parse({ target, text }), "string", `${action}:${target} ${text}`);
  }

  const f = adsFixture((path) => {
    if (path.startsWith("/12/accounts?count=")) {
      return { data: [{ id: "18ce55xxmpl", name: "xMatrix HQ", approval_status: "ACCEPTED", timezone: "America/Los_Angeles", business_name: "MadeByRobot LLC", deleted: false }] };
    }
    if (path.includes("/campaigns?")) {
      return {
        data: [{
          id: "43419996",
          name: "HQ video attention 30s 50 credit",
          entity_status: "ACTIVE",
          currency: "USD",
          daily_budget_amount_local_micro: 25_000_000,
          total_budget_amount_local_micro: 50_000_000,
          start_time: "2026-12-17T14:47:49Z",
          end_time: "2026-12-21T07:33:00Z",
          funding_instrument_id: "fi123",
          servable: true,
        }],
      };
    }
    if (path.includes("/funding_instruments?")) {
      return {
        data: [{
          id: "fi123",
          type: "CREDIT_CARD",
          description: "Mastercard ending in 3106",
          entity_status: "ACTIVE",
          currency: "USD",
          credit_limit_local_micro: 25_000_000,
          funded_amount_local_micro: 46_726_756,
          able_to_fund: true,
        }],
      };
    }
    throw new Error(`unexpected path: ${path}`);
  });

  const acc = await X_ACTIONS.ads_accounts.execute(f.context, parse("ads_accounts", "@xMatrix_hq"));
  assert.match(acc.summary, /18ce55xxmpl \| xMatrix HQ \| status=ACCEPTED \| tz=America\/Los_Angeles/u);
  assert.equal(acc.data?.adsAccounts?.[0]?.id, "18ce55xxmpl");

  const camps = await X_ACTIONS.ads_campaigns.execute(f.context, parse("ads_campaigns", "@xMatrix_hq/18ce55xxmpl", "limit=20"));
  assert.match(camps.summary, /43419996 \| HQ video attention 30s 50 credit \| ACTIVE \| daily=\$25\.00 \| total=\$50\.00/u);
  assert.equal(camps.url, "https://ads.x.com/manager/18ce55xxmpl/campaigns");

  const fund = await X_ACTIONS.ads_funding.execute(f.context, parse("ads_funding", "@xMatrix_hq/18ce55xxmpl"));
  assert.match(fund.summary, /fi123 \| CREDIT_CARD \(Mastercard ending in 3106\) \| ACTIVE \| limit=\$25\.00 \| funded=\$46\.73/u);
  assert.match(fund.summary, /coupon credit balances/u);
  assert.equal(fund.url, "https://ads.x.com/manager/18ce55xxmpl/billing?tab=cc");
});

test("ads_stats auto-discovers campaigns, aggregates nested & video metrics, and freezes account grant", async () => {
  const f = adsFixture((path) => {
    if (path === "/12/accounts/18ce55xxmpl/campaigns?with_deleted=false&count=20") {
      return {
        data: [
          { id: "43407994", name: "HQ quote article 50 credit", entity_status: "ACTIVE", currency: "USD", total_budget_amount_local_micro: 50_000_000 },
          { id: "43419996", name: "HQ video attention 30s 50 credit", entity_status: "ACTIVE", currency: "USD", total_budget_amount_local_micro: 50_000_000 },
        ],
      };
    }
    if (path.startsWith("/12/stats/accounts/18ce55xxmpl?")) {
      return {
        data: [
          {
            id: "43407994",
            id_data: [{
              segment: null,
              metrics: {
                billing: { billed_charge_local_micro: [38_209_213] },
                engagement: { impressions: [38_803], clicks: [157], url_clicks: [3], engagements: [353], likes: [70], retweets: [3], replies: [1], follows: [0] },
              },
            }],
          },
          {
            id: "43419996",
            id_data: [{
              segment: null,
              metrics: {
                billing: { billed_charge_local_micro: [8_517_543] },
                engagement: { impressions: [12_498], clicks: [16], url_clicks: [3], engagements: [1009], likes: [0], retweets: [1], replies: [0], follows: [0] },
                video: { video_content_starts: [7240], video_mrc_views: [2580], video_total_views: [526], video_views_25: [1431], video_views_50: [554], video_views_75: [291], video_views_100: [175] },
              },
            }],
          },
        ],
      };
    }
    throw new Error(`unexpected path: ${path}`);
  });

  const fixedNow = Date.parse("2026-12-17T19:47:00Z");
  const actions = createXAdsActions({
    capability: ctx => ctx.x,
    prepareAccount: async (_ctx, input) => ({ ...input, accountId: hq.id, accountGeneration: hq.generation, accountUsername: hq.username }),
    frozenAccount: async () => hq,
    now: () => fixedNow,
  });

  const stats = await actions.ads_stats.execute(f.context, parse("ads_stats", "@xMatrix_hq/18ce55xxmpl", "days=2"));
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[0].path, "/12/accounts/18ce55xxmpl/campaigns?with_deleted=false&count=20");
  assert.equal(
    f.calls[1].path,
    "/12/stats/accounts/18ce55xxmpl?entity=CAMPAIGN&entity_ids=43407994,43419996&start_time=2026-12-15T20%3A00%3A00Z&end_time=2026-12-17T20%3A00%3A00Z&granularity=TOTAL&placement=ALL_ON_TWITTER&metric_groups=ENGAGEMENT,BILLING,VIDEO",
  );
  assert.match(stats.summary, /Total \(2 campaign\): Spend \$46\.73 \| Impressions 51,301/u);
  assert.match(stats.summary, /43407994 \(HQ quote article 50 credit\) \[ACTIVE\]/u);
  assert.match(stats.summary, /Spend: \$38\.21 \/ \$50\.00 cap \| Impressions: 38,803 \| CPM: \$0\.98/u);
  assert.match(stats.summary, /43419996 \(HQ video attention 30s 50 credit\) \[ACTIVE\]/u);
  assert.match(stats.summary, /Link clicks: 3 \(CTR 0\.02%, CPC \$2\.84\)/u);
  assert.match(stats.summary, /Video: starts=7240, 2s\(MRC\)=2580, views=526, 25%=1431, 50%=554, 75%=291, 100%=175 \(complete 1\.40% impr \/ 2\.42% starts\)/u);
  assert.equal(stats.data?.totals?.spend, 46.726756);
  assert.equal(stats.data?.totals?.impressions, 51301);
  assert.equal(stats.data?.totals?.urlClicks, 6);

  // Stale grant check before any provider I/O on X_ACTIONS.ads_stats
  const prepared = await X_ACTIONS.ads_stats.prepare(f.context, parse("ads_stats", "@xMatrix_hq/18ce55xxmpl"));
  f.connect([{ ...hq, generation: "hq-grant-2" }]);
  await assert.rejects(X_ACTIONS.ads_stats.execute(f.context, prepared), /changed or was reconnected/u);
  assert.equal(f.calls.length, 2);
});

test("ads_stats separates X clicks from missing URL clicks and retains ad group budgets", async () => {
  const f = adsFixture(path => {
    if (path.includes("/line_items?")) {
      return { data: [
        {
          id: "ag1", campaign_id: "campaign1", objective: "WEBSITE_CLICKS", currency: "USD",
          daily_budget_amount_local_micro: 5_000_000, total_budget_amount_local_micro: 30_000_000,
          start_time: "2026-12-16T12:00:00Z", end_time: "2026-12-20T12:00:00Z",
        },
        { id: "ag2", campaign_id: "campaign2" },
      ] };
    }
    assert.match(path, /entity=LINE_ITEM&entity_ids=ag1,ag2/u);
    return { data: [
      { id: "ag1", id_data: [{ metrics: {
        clicks: [1, 3], impressions: [100, 300], billed_charge_local_micro: [1_000_000, 5_000_000],
        url_clicks: null,
      } }] },
      { id: "ag2", id_data: [{ metrics: {
        clicks: [1], impressions: [100], billed_charge_local_micro: [4_000_000], url_clicks: [0],
      } }] },
    ] };
  });
  const result = await X_ACTIONS.ads_stats.execute(f.context, parse("ads_stats", "@xMatrix_hq/18ce55xxmpl", "entity=LINE_ITEM"));
  const [first, second] = result.data.entities;
  assert.equal(first.urlClicks, null);
  assert.equal(first.linkCpc, null);
  assert.equal(first.linkCtr, null);
  assert.equal(first.clicks, 4);
  assert.equal(first.clickRate, 1);
  assert.equal(first.costPerClick, 1.5);
  assert.equal(first.dailyBudgetMicro, 5_000_000);
  assert.equal(first.totalBudgetMicro, 30_000_000);
  assert.equal(first.campaignId, "campaign1");
  assert.equal(first.endTime, "2026-12-20T12:00:00Z");
  assert.equal(second.urlClicks, 0);
  assert.equal(second.linkCtr, 0);
  assert.equal(second.linkCpc, null);
  assert.equal(result.data.totals.urlClicks, null);
  assert.equal(result.data.totals.clicks, 5);
  assert.equal(result.data.totals.clickRate, 1);
  assert.equal(result.data.totals.costPerClick, 2);
  assert.match(result.summary, /Clicks: 4 \(CTR 1\.00%, CPC \$1\.50\) \| Link clicks: —/u);
  assert.match(result.summary, /campaign=campaign1.*daily=\$5\.00.*2026-12-20T12:00:00Z/u);
});

test("ads_stats never derives a zero cost or rate from omitted metric groups", async () => {
  const f = adsFixture(() => ({ data: [{ id: "c1", id_data: [{ metrics: {
    clicks: [2], impressions: [null], url_clicks: [1],
  } }] }] }));
  const result = await X_ACTIONS.ads_stats.execute(f.context, parse("ads_stats", "@xMatrix_hq/18ce55xxmpl", "ids=c1 metrics=ENGAGEMENT"));
  for (const row of [...result.data.entities, result.data.totals]) {
    assert.equal(row.costPerClick, null);
    assert.equal(row.linkCpc, null);
    assert.equal(row.clickRate, null);
    assert.equal(row.linkCtr, null);
    assert.equal(row.spendMicro, null);
    assert.equal(row.impressions, null);
  }
  assert.doesNotMatch(result.summary, /\$0\.00/u);
});
