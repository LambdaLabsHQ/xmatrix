import type { ConnectorAction } from "../provider";
import { record } from "../command-support";
import { createDeclarativeGatewayActions } from "../gateway";
import { describeGoogleError } from "../google-provider-error";
import { providerJson, ProviderRequestError, providerUrl } from "../http";
import { quoteRetrievedText } from "./common";
import { googleHeaders } from "./google-headers";
import { cell, isoDate, keyedOptions, mappedChoices, trailingDays } from "./google-report";

/*
 * Google Analytics 4 (Admin API v1beta for the property list, Data API v1beta
 * for reports), read-only. The grant is the single `analytics.readonly` scope;
 * a property is its numeric id, and Google decides which properties the
 * connected Google user may read.
 */

const ADMIN = "https://analyticsadmin.googleapis.com/v1beta";
const DATA = "https://analyticsdata.googleapis.com/v1beta";
const PROPERTY = /^(?:properties\/)?(\d{1,20})$/u;
const PROPERTY_ID = { property: /^\d{1,20}$/u };
/* Report dimensions by the short names people use, in the order they are listed. */
const DIMENSIONS: Record<string, string> = {
  date: "date", month: "yearMonth", page: "landingPagePlusQueryString", channel: "sessionDefaultChannelGroup",
  source: "sessionSource", source_group: "sessionSourceGroup", medium: "sessionMedium", country: "country",
  device: "deviceCategory", query: "organicGoogleSearchQuery",
  /* App streams (a Firebase project's iOS and Android apps). */
  platform: "platform", os: "operatingSystem", version: "appVersion", event: "eventName", stream: "streamName",
};
/* Linked Search Console metrics in GA4 are only compatible with these dimensions. */
const SEARCH_DIMENSIONS = new Set(["page", "query", "country", "device"]);
/* `metrics=traffic` reads like a website; `metrics=app` counts an app's users, installs (first opens) and events; `metrics=search` reads linked Search Console organic search performance. */
const METRIC_SETS: Record<string, string[]> = {
  traffic: ["sessions", "totalUsers", "engagedSessions", "engagementRate", "keyEvents"],
  app: ["activeUsers", "newUsers", "sessions", "eventCount", "userEngagementDuration"],
  search: ["organicGoogleSearchClicks", "organicGoogleSearchImpressions", "organicGoogleSearchClickThroughRate", "organicGoogleSearchAveragePosition"],
};
/* `channel=organic` keeps sessions Google files under one default channel group. */
const CHANNELS: Record<string, string> = {
  organic: "Organic Search", direct: "Direct", referral: "Referral", social: "Organic Social",
  paid: "Paid Search", email: "Email",
};
const MAX_ROWS = 250;
const MAX_DAYS = 1_095;
const SERVICE = "Google Analytics";

/** `123456789` or `properties/123456789`, normalised to the API resource name. */
export function analyticsProperty(target: string): string | undefined {
  const match = target.match(PROPERTY);
  return match ? `properties/${match[1]}` : undefined;
}

export interface AnalyticsReportOptions { dimensions: string[]; startDate: string; endDate: string; limit: number; channel?: string; metrics?: string[] }

/** `by=date,page days=28 limit=50 channel=organic metrics=app`; every key is optional. Dates are whole UTC days ending today. */
export function analyticsReportOptions(input: string, now = Date.now()): AnalyticsReportOptions | string {
  const options = keyedOptions(input, ["by", "days", "limit", "channel", "metrics"],
    "use by=<date,page,…|none> days=<1-1095> limit=<1-250> channel=<organic,…> metrics=<traffic|app|search>");
  if (typeof options === "string") return options;
  const set = options.get("metrics") ?? "traffic";
  if (!Object.hasOwn(METRIC_SETS, set)) return `metrics is one of ${Object.keys(METRIC_SETS).join(", ")}`;
  const by = options.get("by") ?? (set === "search" ? "page" : "date");
  const byChoices = by === "none" ? [] : by.split(",");
  if (set === "search" && byChoices.some(choice => !SEARCH_DIMENSIONS.has(choice))) {
    return "metrics=search supports by=none or up to three of page, query, country, device";
  }
  if (set !== "search" && byChoices.includes("query")) {
    return "by=query requires metrics=search";
  }
  const dimensions = mappedChoices(byChoices, DIMENSIONS, 3);
  if (!dimensions) {
    return `by is none or up to three of ${Object.keys(DIMENSIONS).join(", ")}`;
  }
  const days = Number(options.get("days") ?? "28");
  const limit = Number(options.get("limit") ?? "50");
  if (!Number.isSafeInteger(days) || days < 1 || days > MAX_DAYS) return `days is a whole number from 1 to ${MAX_DAYS}`;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_ROWS) return `limit is a whole number from 1 to ${MAX_ROWS}`;
  const channels = mappedChoices(options.has("channel") ? [options.get("channel")!] : [], CHANNELS);
  if (!channels) return `channel is one of ${Object.keys(CHANNELS).join(", ")}`;
  if (set === "search" && channels.length) {
    return "metrics=search reads linked Search Console organic data and cannot be combined with channel=";
  }
  const { start, end } = trailingDays(days, now);
  return { dimensions, startDate: isoDate(start), endDate: isoDate(end),
    limit, ...(channels.length ? { channel: channels[0]! } : {}), ...(set === "traffic" ? {} : { metrics: METRIC_SETS[set]! }) };
}

/** The runReport body: one date range, one metric set, newest dates first or the largest first metric first. */
export function analyticsReportBody(options: AnalyticsReportOptions): Record<string, unknown> {
  const metrics = options.metrics ?? METRIC_SETS.traffic!;
  return {
    dateRanges: [{ startDate: options.startDate, endDate: options.endDate }],
    dimensions: options.dimensions.map(name => ({ name })),
    metrics: metrics.map(name => ({ name })),
    orderBys: [options.dimensions[0] === "date" ? { dimension: { dimensionName: "date" }, desc: true } : { metric: { metricName: metrics[0]! }, desc: true }],
    limit: options.limit,
    metricAggregations: ["TOTAL"],
    ...(options.channel ? { dimensionFilter: { filter: { fieldName: "sessionDefaultChannelGroup",
      stringFilter: { matchType: "EXACT", value: options.channel } } } } : {}),
  };
}

function values(row: unknown, field: "dimensionValues" | "metricValues"): string[] {
  const cells = record(row)[field];
  return Array.isArray(cells) ? cells.map(value => cell(record(value).value)) : [];
}

/** GA4 dates as `2026-10-12` and months as `2026-10`; fractional metrics such as engagementRate to two places. */
function readable(dimensions: string[], row: string[]): string[] {
  return row.map((value, index) => {
    const dimension = dimensions[index];
    if (dimension === "date" && /^\d{8}$/u.test(value)) return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6)}`;
    if (dimension === "yearMonth" && /^\d{6}$/u.test(value)) return `${value.slice(0, 4)}-${value.slice(4)}`;
    return index >= dimensions.length && /^-?\d+\.\d{3,}$/u.test(value) ? Number(value).toFixed(2) : value;
  });
}

const GA_GATEWAY = createDeclarativeGatewayActions({
  providerId: "googleanalytics",
  providerName: SERVICE,
  requires: ["oauthToken"],
  resolveUrl: (_credentials, path) => {
    const isData = /(?:\/metadata|:(?:runReport|runRealtimeReport|runPivotReport|batchRunReports|checkCompatibility))$/u.test(path);
    return providerUrl(isData ? "https://analyticsdata.googleapis.com" : "https://analyticsadmin.googleapis.com", path);
  },
  headers: credentials => googleHeaders(credentials, SERVICE),
  describeError: describeGoogleError,
  recipes: [
    "Read-only (`analytics.readonly` scope). Admin routes go to `analyticsadmin.googleapis.com`; `/metadata`, `:runReport`, `:runRealtimeReport`, `:runPivotReport`, `:batchRunReports` and `:checkCompatibility` go to `analyticsdata.googleapis.com`.",
    "Use `GET:/v1beta/properties/<id>/metadata select=metrics[].apiName` to inspect live available Data API metrics and custom dimensions/metrics on a property.",
    "Linked Search Console organic metrics (`metrics=search` or `organicGoogleSearch*`) require a Search Console link created in the GA4 Admin UI (Admin API has no `searchConsoleLinks` endpoint); for Search Generative AI metrics (AI Overviews / AI Mode), use `@googlesearchconsole:query:<property> scope=generativeAi` until exposed in GA4 Data API.",
  ],
  routes: [
    { method: "GET", pattern: "/v1beta/accountSummaries", effect: "read", summary: "List GA4 account and property summaries" },
    { method: "GET", pattern: "/v1beta/properties/{property}", effect: "read", params: PROPERTY_ID, summary: "Read GA4 property settings" },
    { method: "GET", pattern: "/v1beta/properties/{property}/dataStreams", effect: "read", params: PROPERTY_ID, summary: "List web/iOS/Android data streams" },
    { method: "GET", pattern: "/v1beta/properties/{property}/keyEvents", effect: "read", params: PROPERTY_ID, summary: "List configured key events (conversions)" },
    { method: "GET", pattern: "/v1beta/properties/{property}/googleAdsLinks", effect: "read", params: PROPERTY_ID, summary: "List linked Google Ads accounts" },
    { method: "GET", pattern: "/v1beta/properties/{property}/firebaseLinks", effect: "read", params: PROPERTY_ID, summary: "List linked Firebase projects" },
    { method: "GET", pattern: "/v1beta/properties/{property}/customDimensions", effect: "read", params: PROPERTY_ID, summary: "List property custom dimensions" },
    { method: "GET", pattern: "/v1beta/properties/{property}/customMetrics", effect: "read", params: PROPERTY_ID, summary: "List property custom metrics" },
    { method: "GET", pattern: "/v1beta/properties/{property}/metadata", effect: "read", params: PROPERTY_ID, summary: "Read live Data API dimensions and metrics (`GET:/v1beta/properties/12345/metadata`)" },
    { method: "POST", pattern: "/v1beta/properties/{property}:runReport", effect: "read", params: PROPERTY_ID, summary: "Run custom GA4 report (`POST:/v1beta/properties/12345:runReport`)" },
    { method: "POST", pattern: "/v1beta/properties/{property}:runRealtimeReport", effect: "read", params: PROPERTY_ID, summary: "Run realtime GA4 report (`POST:/v1beta/properties/12345:runRealtimeReport`)" },
    { method: "POST", pattern: "/v1beta/properties/{property}:runPivotReport", effect: "read", params: PROPERTY_ID, summary: "Run pivot GA4 report (`POST:/v1beta/properties/12345:runPivotReport`)" },
    { method: "POST", pattern: "/v1beta/properties/{property}:batchRunReports", effect: "read", params: PROPERTY_ID, summary: "Run multiple GA4 reports in one call (`POST:/v1beta/properties/12345:batchRunReports`)" },
    { method: "POST", pattern: "/v1beta/properties/{property}:checkCompatibility", effect: "read", params: PROPERTY_ID, summary: "Check dimension and metric compatibility (`POST:/v1beta/properties/12345:checkCompatibility`)" },
  ],
});

export const GOOGLE_ANALYTICS_ACTIONS: Record<string, ConnectorAction> = {
  ...GA_GATEWAY,
  list_properties: {
    effect: "read", requires: ["oauthToken"],
    parse(statement) {
      return statement.target === "*" && !statement.text.trim() ? {} : "use @googleanalytics:list_properties:*";
    },
    async execute({ credentials }) {
      const result = await providerJson(`${ADMIN}/accountSummaries?pageSize=200`, { describeError: describeGoogleError, headers: googleHeaders(credentials, SERVICE) });
      if (result.accountSummaries !== undefined && !Array.isArray(result.accountSummaries)) {
        throw new ProviderRequestError(502, "Google did not return a Google Analytics account list");
      }
      const lines: string[] = [];
      for (const value of (result.accountSummaries as unknown[] | undefined) ?? []) {
        const account = record(value);
        const properties = Array.isArray(account.propertySummaries) ? account.propertySummaries : [];
        for (const property of properties) {
          const summary = record(property);
          lines.push([cell(summary.property), cell(summary.displayName), cell(summary.propertyType), cell(account.displayName)].join("\t"));
        }
      }
      const shown = lines.slice(0, MAX_ROWS);
      return { summary: `Google Analytics properties (${lines.length}${lines.length > MAX_ROWS ? `; first ${MAX_ROWS} shown` : ""}; ` +
        "property, name, type, account):\n" + quoteRetrievedText(shown.join("\n") || "(no Google Analytics properties for the connected Google account)") };
    },
  },
  report: {
    effect: "read", requires: ["oauthToken"],
    parse(statement) {
      const property = analyticsProperty(statement.target);
      if (!property) return "name a property: 123456789";
      const options = analyticsReportOptions(statement.text);
      return typeof options === "string" ? options : { property, options: JSON.stringify(options) };
    },
    async execute({ credentials }, input) {
      const options = JSON.parse(input.options!) as AnalyticsReportOptions;
      const result = await providerJson(`${DATA}/${input.property}:runReport`, { method: "POST",
        describeError: describeGoogleError, headers: googleHeaders(credentials, SERVICE), json: analyticsReportBody(options) });
      if (!Array.isArray(result.metricHeaders) || (result.rows !== undefined && !Array.isArray(result.rows))) {
        throw new ProviderRequestError(502, "Google did not return a Google Analytics report");
      }
      const header = [...options.dimensions, ...(result.metricHeaders as unknown[]).map(value => cell(record(value).name))];
      const rows = ((result.rows as unknown[] | undefined) ?? []).map(row =>
        readable(options.dimensions, [...values(row, "dimensionValues"), ...values(row, "metricValues")]).join("\t"));
      const totals = Array.isArray(result.totals) ? readable([], values(result.totals[0], "metricValues")) : [];
      const lines = [header.join("\t"), ...rows, ...(totals.length ? [`TOTAL\t${totals.join("\t")}`] : [])];
      const kind = options.metrics?.[0] === "organicGoogleSearchClicks"
        ? "linked Search Console organic search"
        : options.metrics
          ? "app activity (newUsers counts first opens)"
          : "traffic";
      return { summary: `Google Analytics ${kind} for ${input.property}${options.channel ? ` (${options.channel} sessions)` : ""}, ` +
        `${options.startDate} to ${options.endDate} in the property time zone (recent days are still being processed):\n` +
        quoteRetrievedText(rows.length ? lines.join("\n") : "(no data for this range)") };
    },
  },
};

/** Confirm the grant with a real read; the property list is not stored. */
export async function verifyGoogleAnalytics(credentials: Readonly<Record<string, string>>): Promise<void> {
  const result = await providerJson(`${ADMIN}/accountSummaries?pageSize=1`, { describeError: describeGoogleError, headers: googleHeaders(credentials, SERVICE) });
  if (result.accountSummaries !== undefined && !Array.isArray(result.accountSummaries)) {
    throw new ProviderRequestError(502, "Google did not confirm Google Analytics access");
  }
}
