import { record } from "../record";
import { createDeclarativeGatewayActions, gatewayRoutes } from "../gateway";
import { providerUrl } from "../http";
import type { ConnectorAction } from "../provider";
import { googleHeaders, googleJson } from "./google-headers";
import { boundedInt, cell, googleAction, googleListArray, isoDate, keyedOptions, quotedReport, setDateSearchParams,
  starReadAction, trailingDays } from "./google-report";

const ACCOUNTS = "https://mybusinessaccountmanagement.googleapis.com/v1";
const INFORMATION = "https://mybusinessbusinessinformation.googleapis.com/v1";
const PERFORMANCE = "https://businessprofileperformance.googleapis.com/v1";
const REVIEWS = "https://mybusiness.googleapis.com/v4";
const SERVICE = "Google Business Profile", ACCOUNT = /^accounts\/\d{1,30}$/u;
const LOCATION = /^(accounts\/\d{1,30})\/(locations\/\d{1,30})$/u;
const REVIEW = /^(accounts\/\d{1,30}\/locations\/\d{1,30})\/reviews\/([A-Za-z0-9_-]{1,200})$/u;
const NUM_ID = /^\d{1,30}$/u, ACC_LOC = { account: NUM_ID, location: NUM_ID }, MAX_ROWS = 100, MAX_REPLY = 4_096;
const METRICS = [
  "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH", "BUSINESS_IMPRESSIONS_MOBILE_SEARCH", "BUSINESS_IMPRESSIONS_DESKTOP_MAPS",
  "BUSINESS_IMPRESSIONS_MOBILE_MAPS", "WEBSITE_CLICKS", "CALL_CLICKS", "BUSINESS_DIRECTION_REQUESTS",
];
const STARS: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
const list = (value: unknown, what: string) => googleListArray(value, `Google did not return ${what}`);

const locationOnly = (statement: { target: string; text: string }, usage: string): Record<string, string> | string => {
  const match = statement.target.match(LOCATION);
  return match ? { account: match[1]!, location: match[2]! } : usage;
};

const GBP_GATEWAY = createDeclarativeGatewayActions({
  providerId: "googlebusinessprofile", providerName: SERVICE, requires: ["oauthToken"],
  resolveUrl: (_credentials, path) => providerUrl(
    path.startsWith("v4/") ? "https://mybusiness.googleapis.com"
      : path.includes(":fetchMultiDailyMetricsTimeSeries") || path.includes("/searchkeywords/") ? "https://businessprofileperformance.googleapis.com"
        : path.includes("/locations") ? "https://mybusinessbusinessinformation.googleapis.com"
          : "https://mybusinessaccountmanagement.googleapis.com",
    path,
  ),
  headers: credentials => googleHeaders(credentials, SERVICE),
  routes: gatewayRoutes([
    ["/v1/accounts", "List Business Profile accounts"],
    ["/v1/accounts/{account}/locations", "List locations (`?readMask=name,title,storefrontAddress,websiteUri`)", { params: { account: NUM_ID } }],
    ["/v1/locations/{locationAction}", "Read location or fetch performance time series",
      { params: { locationAction: /^\d{1,30}(?::fetchMultiDailyMetricsTimeSeries)?$/u } }],
    ["PATCH", "/v1/locations/{location}", "write", "Update Business Profile location attributes (`?updateMask=...`)",
      { params: { location: NUM_ID }, snapshotPath: "/v1/locations/{location}" }],
    ["/v4/accounts/{account}/locations/{location}/reviews", "List customer reviews", { params: ACC_LOC }],
    ["/v4/accounts/{account}/locations/{location}/reviews/{review}", "Read one customer review", { params: ACC_LOC }],
    ["PUT", "/v4/accounts/{account}/locations/{location}/reviews/{review}/reply", "write", "Publish or replace public review reply",
      { params: ACC_LOC, snapshotPath: "/v4/accounts/{account}/locations/{location}/reviews/{review}" }],
    ["DELETE", "/v4/accounts/{account}/locations/{location}/reviews/{review}/reply", "write", "Delete public review reply",
      { params: ACC_LOC, snapshotPath: "/v4/accounts/{account}/locations/{location}/reviews/{review}" }],
  ]),
});

export const GOOGLE_BUSINESS_PROFILE_ACTIONS: Record<string, ConnectorAction> = {
  ...GBP_GATEWAY,
  list_accounts: starReadAction("use @googlebusinessprofile:list_accounts:*", async ({ credentials }) => {
    const result = await googleJson(credentials, SERVICE, `${ACCOUNTS}/accounts?pageSize=20`);
    const lines = list(result.accounts, "a Business Profile account list").map(a => [cell(a.name), cell(a.accountName), cell(a.type), cell(a.role)].join("\t"));
    return quotedReport("Business Profile accounts (name, account name, type, your role):",
      lines.join("\n") || "(no Business Profile accounts for the connected Google account)");
  }),
  list_locations: googleAction("read",
    s => ACCOUNT.test(s.target) && !s.text.trim() ? { account: s.target } : "name an account: accounts/123",
    async ({ credentials }, input) => {
      const url = new URL(`${INFORMATION}/${input.account}/locations`);
      url.searchParams.set("readMask", "name,title,storefrontAddress,websiteUri,metadata");
      url.searchParams.set("pageSize", String(MAX_ROWS));
      const result = await googleJson(credentials, SERVICE, url);
      const lines = list(result.locations, "a location list").map(loc => {
        const addr = record(loc.storefrontAddress);
        const street = Array.isArray(addr.addressLines) ? addr.addressLines.map(cell).join(", ") : "";
        return [`${input.account}/${cell(loc.name)}`, cell(loc.title), [street, cell(addr.locality)].filter(Boolean).join(", "),
          cell(loc.websiteUri), cell(record(loc.metadata).mapsUri)].join("\t");
      });
      return quotedReport(`Locations of ${input.account} (location, title, address, website, Maps):`, lines.join("\n") || "(no locations)");
    }),
  performance: googleAction("read", statement => {
    const usage = "name a location and a range: accounts/1/locations/2 [days=1-540]";
    const target = locationOnly(statement, usage), options = keyedOptions(statement.text, ["days"], usage);
    if (typeof target === "string" || typeof options === "string") return usage;
    const days = boundedInt(options.get("days"), 28, 1, 540, "days");
    return typeof days === "string" ? usage : { ...target, days: String(days) };
  }, async ({ credentials }, input, now = Date.now()) => {
    const { start, end } = trailingDays(Number(input.days), now - 3 * 86_400_000);
    const url = new URL(`${PERFORMANCE}/${input.location}:fetchMultiDailyMetricsTimeSeries`);
    for (const metric of METRICS) url.searchParams.append("dailyMetrics", metric);
    setDateSearchParams(url.searchParams, "dailyRange.start_date", start);
    setDateSearchParams(url.searchParams, "dailyRange.end_date", end);
    const result = await googleJson(credentials, SERVICE, url);
    const totals = new Map<string, number>();
    for (const group of list(result.multiDailyMetricTimeSeries, "performance metrics")) {
      for (const series of list(group.dailyMetricTimeSeries, "performance metrics")) {
        const values = list(record(series.timeSeries).datedValues, "performance metrics");
        totals.set(String(series.dailyMetric), values.reduce((sum, v) => sum + Number(v.value ?? 0), 0));
      }
    }
    return quotedReport(`Business Profile performance for ${input.account}/${input.location}, ${isoDate(start)} to ${isoDate(end)}:`,
      METRICS.map(m => `${m.toLowerCase()}\t${totals.get(m) ?? 0}`).join("\n"));
  }),
  reviews: googleAction("read",
    s => s.text.trim() ? "name a location: accounts/1/locations/2" : locationOnly(s, "name a location: accounts/1/locations/2"),
    async ({ credentials }, input) => {
      const result = await googleJson(credentials, SERVICE, `${REVIEWS}/${input.account}/${input.location}/reviews?pageSize=50&orderBy=updateTime%20desc`);
      const lines = list(result.reviews, "reviews").map(r => [
        cell(r.name), Object.hasOwn(STARS, String(r.starRating)) ? STARS[String(r.starRating)] : "-",
        cell(r.updateTime).slice(0, 10), r.reviewReply ? "replied" : "no reply", cell(record(r.reviewer).displayName), cell(r.comment),
      ].join("\t"));
      return quotedReport(
        `Newest reviews of ${input.account}/${input.location} (average ${cell(result.averageRating)} from `
          + `${cell(result.totalReviewCount)}; review, stars, updated, reply, reviewer, text):`,
        lines.join("\n") || "(no reviews)",
      );
    }),
  reply_review: googleAction("write", statement => {
    const comment = statement.text.trim();
    return REVIEW.test(statement.target) && comment && comment.length <= MAX_REPLY
      ? { review: statement.target, comment }
      : `name a review and the reply text (at most ${MAX_REPLY} characters): accounts/1/locations/2/reviews/<id> <reply>`;
  }, async ({ credentials }, input) => {
    await googleJson(credentials, SERVICE, `${REVIEWS}/${input.review}/reply`, { method: "PUT", json: { comment: input.comment } });
    return { summary: `Posted the public reply to ${input.review}; it replaces any earlier reply.` };
  }),
};

export async function verifyGoogleBusinessProfile(credentials: Readonly<Record<string, string>>): Promise<void> {
  list((await googleJson(credentials, SERVICE, `${ACCOUNTS}/accounts?pageSize=1`)).accounts, "Business Profile access");
}
