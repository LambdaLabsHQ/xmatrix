import type { ConnectorAction } from "../provider";
import { record } from "../record";
import { createDeclarativeGatewayActions, gatewayRoutes } from "../gateway";
import { describeGoogleError } from "../google-provider-error";
import { ProviderRequestError, providerUrl } from "../http";
import { googleHeaders, googleJson } from "./google-headers";
import {
  cell, formatCompactDate, googleAction, googleListArray, isoDate, keyedOptions,
  mappedChoices, quotedReport, reportWindowLimits, starReadAction, trailingDays,
} from "./google-report";

const ADMIN = "https://analyticsadmin.googleapis.com/v1beta";
const DATA = "https://analyticsdata.googleapis.com/v1beta";
const PROPERTY = /^(?:properties\/)?(\d{1,20})$/u;
const PROPERTY_ID = { property: /^\d{1,20}$/u };
const DIMENSIONS: Record<string, string> = {
  date: "date", month: "yearMonth", page: "landingPagePlusQueryString", channel: "sessionDefaultChannelGroup",
  source: "sessionSource", medium: "sessionMedium", country: "country", device: "deviceCategory",
  platform: "platform", os: "operatingSystem", version: "appVersion", event: "eventName", stream: "streamName",
};
const SEARCH_DIMENSIONS = new Set(["page", "country", "device"]);
const METRIC_SETS: Record<string, string[]> = {
  traffic: ["sessions", "totalUsers", "engagedSessions", "engagementRate", "keyEvents"],
  app: ["activeUsers", "newUsers", "sessions", "eventCount", "userEngagementDuration"],
  search: ["organicGoogleSearchClicks", "organicGoogleSearchImpressions", "organicGoogleSearchClickThroughRate", "organicGoogleSearchAveragePosition"],
};
const CHANNELS: Record<string, string> = {
  organic: "Organic Search", direct: "Direct", referral: "Referral", social: "Organic Social", paid: "Paid Search", email: "Email",
};
const MAX_ROWS = 250, MAX_DAYS = 1_095, SERVICE = "Google Analytics";

export const analyticsProperty = (target: string): string | undefined => {
  const match = target.match(PROPERTY);
  return match ? `properties/${match[1]}` : undefined;
};

export interface AnalyticsReportOptions {
  dimensions: string[]; startDate: string; endDate: string; limit: number; channel?: string; metrics?: string[];
}

export function analyticsReportOptions(input: string, now = Date.now()): AnalyticsReportOptions | string {
  const options = keyedOptions(input, ["by", "days", "limit", "channel", "metrics"],
    "use by=<date,page,…|none> days=<1-1095> limit=<1-250> channel=<organic,…> metrics=<traffic|app|search>");
  if (typeof options === "string") return options;
  const set = options.get("metrics") ?? "traffic";
  if (!Object.hasOwn(METRIC_SETS, set)) return `metrics is one of ${Object.keys(METRIC_SETS).join(", ")}`;
  const by = options.get("by") ?? (set === "search" ? "page" : "date"), byChoices = by === "none" ? [] : by.split(",");
  if (set === "search" && byChoices.some(c => !SEARCH_DIMENSIONS.has(c))) return "metrics=search supports by=none or up to three of page, country, device";
  const dimensions = mappedChoices(byChoices, DIMENSIONS, 3);
  if (!dimensions) return `by is none or up to three of ${Object.keys(DIMENSIONS).join(", ")}`;
  const bounds = reportWindowLimits(options, 28, MAX_DAYS, MAX_ROWS);
  if (typeof bounds === "string") return bounds;
  const channels = mappedChoices(options.has("channel") ? [options.get("channel")!] : [], CHANNELS);
  if (!channels) return `channel is one of ${Object.keys(CHANNELS).join(", ")}`;
  if (set === "search" && channels.length) return "metrics=search reads linked Search Console organic data and cannot be combined with channel=";
  const { start, end } = trailingDays(bounds.days, now);
  return {
    dimensions, startDate: isoDate(start), endDate: isoDate(end), limit: bounds.limit,
    ...(channels.length ? { channel: channels[0]! } : {}), ...(set === "traffic" ? {} : { metrics: METRIC_SETS[set]! }),
  };
}

export function analyticsReportBody(options: AnalyticsReportOptions): Record<string, unknown> {
  const metrics = options.metrics ?? METRIC_SETS.traffic!;
  return {
    dateRanges: [{ startDate: options.startDate, endDate: options.endDate }],
    dimensions: options.dimensions.map(name => ({ name })),
    metrics: metrics.map(name => ({ name })),
    orderBys: [options.dimensions[0] === "date" ? { dimension: { dimensionName: "date" }, desc: true } : { metric: { metricName: metrics[0]! }, desc: true }],
    limit: options.limit, metricAggregations: ["TOTAL"],
    ...(options.channel ? { dimensionFilter: { filter: { fieldName: "sessionDefaultChannelGroup",
      stringFilter: { matchType: "EXACT", value: options.channel } } } } : {}),
  };
}

const values = (row: unknown, field: "dimensionValues" | "metricValues"): string[] => {
  const cells = record(row)[field];
  return Array.isArray(cells) ? cells.map(v => cell(record(v).value)) : [];
};

const readable = (dimensions: string[], row: string[]): string[] =>
  row.map((v, i) => dimensions[i] === "date" ? formatCompactDate(v, "day")
    : dimensions[i] === "yearMonth" ? formatCompactDate(v, "month")
    : i >= dimensions.length && /^-?\d+\.\d{3,}$/u.test(v) ? Number(v).toFixed(2) : v);

const GA_GATEWAY = createDeclarativeGatewayActions({
  providerId: "googleanalytics", providerName: SERVICE, requires: ["oauthToken"],
  resolveUrl: (_credentials, path) => providerUrl(
    /(?:\/metadata|:(?:runReport|runRealtimeReport|runPivotReport|batchRunReports|checkCompatibility))$/u.test(path)
      ? "https://analyticsdata.googleapis.com" : "https://analyticsadmin.googleapis.com", path),
  headers: credentials => googleHeaders(credentials, SERVICE),
  describeError: describeGoogleError,
  recipes: [
    "Read-only (`analytics.readonly` scope). Admin routes go to `analyticsadmin.googleapis.com`; `/metadata`, `:runReport`, `:runRealtimeReport`, `:runPivotReport`, `:batchRunReports` and `:checkCompatibility` go to `analyticsdata.googleapis.com`.",
    "Use `GET:/v1beta/properties/<id>/metadata select=metrics[].apiName` to inspect live available Data API metrics and custom dimensions/metrics on a property.",
    "Linked Search Console organic metrics (`metrics=search` or `organicGoogleSearch*`) require a Search Console link created in the GA4 Admin UI (Admin API has no `searchConsoleLinks` endpoint) and work by `landingPagePlusQueryString`, `country` or `deviceCategory` (joinable with `sessions`/`engagedSessions`/`engagementRate`/`keyEvents` via `POST:runReport`); for Search queries or Search Generative AI metrics (AI Overviews / AI Mode), use `@googlesearchconsole:query:<property>` (with `scope=generativeAi`).",
  ],
  routes: gatewayRoutes([
    ["/v1beta/accountSummaries", "List GA4 account and property summaries"],
    ["/v1beta/properties/{property}", "Read GA4 property settings", { params: PROPERTY_ID }],
    ["/v1beta/properties/{property}/dataStreams", "List web/iOS/Android data streams", { params: PROPERTY_ID }],
    ["/v1beta/properties/{property}/keyEvents", "List configured key events (conversions)", { params: PROPERTY_ID }],
    ["/v1beta/properties/{property}/googleAdsLinks", "List linked Google Ads accounts", { params: PROPERTY_ID }],
    ["/v1beta/properties/{property}/firebaseLinks", "List linked Firebase projects", { params: PROPERTY_ID }],
    ["/v1beta/properties/{property}/customDimensions", "List property custom dimensions", { params: PROPERTY_ID }],
    ["/v1beta/properties/{property}/customMetrics", "List property custom metrics", { params: PROPERTY_ID }],
    ["/v1beta/properties/{property}/metadata", "Read live Data API dimensions and metrics (`GET:/v1beta/properties/12345/metadata`)", { params: PROPERTY_ID }],
    ["POST", "/v1beta/properties/{property}:runReport", "read", "Run custom GA4 report (`POST:/v1beta/properties/12345:runReport`)", { params: PROPERTY_ID }],
    ["POST", "/v1beta/properties/{property}:runRealtimeReport", "read", "Run realtime GA4 report (`POST:/v1beta/properties/12345:runRealtimeReport`)",
      { params: PROPERTY_ID }],
    ["POST", "/v1beta/properties/{property}:runPivotReport", "read", "Run pivot GA4 report (`POST:/v1beta/properties/12345:runPivotReport`)",
      { params: PROPERTY_ID }],
    ["POST", "/v1beta/properties/{property}:batchRunReports", "read",
      "Run multiple GA4 reports in one call (`POST:/v1beta/properties/12345:batchRunReports`)", { params: PROPERTY_ID }],
    ["POST", "/v1beta/properties/{property}:checkCompatibility", "read",
      "Check dimension and metric compatibility (`POST:/v1beta/properties/12345:checkCompatibility`)", { params: PROPERTY_ID }],
  ]),
});

export const GOOGLE_ANALYTICS_ACTIONS: Record<string, ConnectorAction> = {
  ...GA_GATEWAY,
  list_properties: starReadAction("use @googleanalytics:list_properties:*", async ({ credentials }) => {
    const result = await googleJson(credentials, SERVICE, `${ADMIN}/accountSummaries?pageSize=200`, { googleError: true });
    const lines = googleListArray(result.accountSummaries, "Google did not return a Google Analytics account list").flatMap(account =>
      (Array.isArray(account.propertySummaries) ? account.propertySummaries : []).map(p => {
        const s = record(p);
        return [cell(s.property), cell(s.displayName), cell(s.propertyType), cell(account.displayName)].join("\t");
      }));
    return quotedReport(
      `Google Analytics properties (${lines.length}${lines.length > MAX_ROWS ? `; first ${MAX_ROWS} shown` : ""}; property, name, type, account):`,
      lines.slice(0, MAX_ROWS).join("\n") || "(no Google Analytics properties for the connected Google account)",
    );
  }),
  report: googleAction("read", statement => {
    const property = analyticsProperty(statement.target);
    if (!property) return "name a property: 123456789";
    const options = analyticsReportOptions(statement.text);
    return typeof options === "string" ? options : { property, options: JSON.stringify(options) };
  }, async ({ credentials }, input) => {
    const options = JSON.parse(input.options!) as AnalyticsReportOptions;
    const result = await googleJson(credentials, SERVICE, `${DATA}/${input.property}:runReport`, {
      method: "POST", googleError: true, json: analyticsReportBody(options),
    });
    if (!Array.isArray(result.metricHeaders) || (result.rows !== undefined && !Array.isArray(result.rows))) {
      throw new ProviderRequestError(502, "Google did not return a Google Analytics report");
    }
    const header = [...options.dimensions, ...(result.metricHeaders as unknown[]).map(v => cell(record(v).name))];
    const rows = ((result.rows as unknown[] | undefined) ?? []).map(row =>
      readable(options.dimensions, [...values(row, "dimensionValues"), ...values(row, "metricValues")]).join("\t"));
    const totals = Array.isArray(result.totals) ? readable([], values(result.totals[0], "metricValues")) : [];
    const lines = [header.join("\t"), ...rows, ...(totals.length ? [`TOTAL\t${totals.join("\t")}`] : [])];
    const kind = options.metrics?.[0] === "organicGoogleSearchClicks" ? "linked Search Console organic search"
      : options.metrics ? "app activity (newUsers counts first opens)" : "traffic";
    return quotedReport(
      `Google Analytics ${kind} for ${input.property}${options.channel ? ` (${options.channel} sessions)` : ""}, `
      + `${options.startDate} to ${options.endDate} in the property time zone (recent days are still being processed):`,
      rows.length ? lines.join("\n") : "(no data for this range)",
    );
  }),
};

export async function verifyGoogleAnalytics(credentials: Readonly<Record<string, string>>): Promise<void> {
  googleListArray((await googleJson(credentials, SERVICE, `${ADMIN}/accountSummaries?pageSize=1`, { googleError: true })).accountSummaries,
    "Google did not confirm Google Analytics access");
}
